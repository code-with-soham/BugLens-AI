import { githubAuth, prepareGitHub } from "../githubAuth.js";
import { prepareReplays } from "../replays.js";
import { installCollector } from "../monitor.js";
import { prepareMedia } from "../media.js";
import { tracker } from "../tracker.js";
import express from "express";
import helmet from "helmet";
import cookies from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { MongoClient } from "mongodb";
import { scrypt, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const app = express();
export default app;
const lifetime = 7 * 86400000;
const options = {
  httpOnly: true,
  sameSite: "strict",
  secure: !!process.env.VERCEL || process.env.NODE_ENV === "production",
  path: "/",
};
const digest = (value) => createHash("sha256").update(value).digest("hex");
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 160 * 1024 * 1024,
  });
let connection,
  client,
  retryAt = 0;
function logFailure(error) {
  // Only predefined labels reach the log. Driver messages can contain connection details.
  const category =
    error.code === 18 || error.code === 8000
      ? "authentication"
      : error.code === 13
        ? "permission"
        : error.name === "MongoParseError" || error.name === "TypeError"
          ? "configuration"
          : ["ENOTFOUND", "ENODATA", "ESERVFAIL"].includes(error.code)
            ? "dns"
            : error.name === "MongoServerSelectionError" ||
                error.name === "MongoNetworkError"
              ? "connectivity"
              : "database";
  console.error("BugLens database unavailable: " + category);
}
export async function disconnect() {
  await client?.close();
  client = undefined;
  retryAt = 0;
  connection = undefined;
}
function database() {
  if (Date.now() < retryAt) throw new Error("Database unavailable");
  return (connection ??= connect().catch(async (error) => {
    logFailure(error);
    await disconnect();
    retryAt = Date.now() + 15000;
    throw error;
  }));
}
async function connect() {
  const mongo = await new MongoClient(process.env.MONGODB_URI, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
  }).connect();
  client = mongo;
  const db = mongo.db("buglens");
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db
    .collection("sessions")
    .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await prepareMedia(db);
  await prepareReplays(db);
  await prepareGitHub(db);
  await db.collection("monitors").createIndex({ key: 1 }, { unique: true });
  return db;
}
if (process.env.VERCEL) app.set("trust proxy", 1);
app.use(helmet());
installCollector(app, database);
app.use(
  cookies(),
  express.json({ limit: "24kb" }),
  express.raw({ type: "application/octet-stream", limit: "2mb" }),
);
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method !== "GET" &&
    ((!req.is("json") &&
      !(
        req.method === "PUT" &&
        req.query.resource === "evidence" &&
        req.is("application/octet-stream")
      )) ||
      req.get("X-BugLens") !== "1")
  )
    return res.status(403).json({ error: "Invalid request." });
  next();
});
app.all(
  "/api",
  (req, res, next) =>
    req.query.resource === "github" && req.query.op === "start"
      ? authLimit(req, res, next)
      : next(),
  githubAuth(database, digest, options, lifetime),
);
const authLimit = rateLimit({
  windowMs: 600000,
  limit: 30,
  message: { error: "Too many attempts. Retry later." },
});
app.all("/api", tracker(database, digest));
app.get("/api", async (req, res) => {
  if (!process.env.MONGODB_URI) return res.json({ accounts: false });
  let db;
  try {
    db = await database();
    if (!req.cookies.sid) {
      await db.command({ ping: 1 }, { timeoutMS: 4000 });
      return res.json({ accounts: true });
    }
  } catch {
    return res.json({ accounts: false });
  }
  const session = await db
    .collection("sessions")
    .findOne({ _id: digest(req.cookies.sid), expires: { $gt: new Date() } });
  res.json({ accounts: true, user: session?.user });
});
app.post(
  "/api",
  rateLimit({
    windowMs: 600000,
    limit: 20,
    message: { error: "Too many attempts. Try again in 10 minutes." },
  }),
  async (req, res) => {
    const { op } = req.query;
    if (!process.env.MONGODB_URI)
      return res
        .status(503)
        .json({ error: "Accounts are offline. Try the guest demo." });
    const db = await database();
    const sessions = db.collection("sessions"),
      users = db.collection("users");
    if (op === "logout") {
      if (req.cookies.sid)
        await sessions.deleteOne({ _id: digest(req.cookies.sid) });
      return res
        .clearCookie("sid", options)
        .clearCookie("blgithub", options)
        .clearCookie("blflow", { ...options, sameSite: "lax" })
        .json({});
    }
    if (!["signup", "login"].includes(op)) return res.sendStatus(404);
    const { password, email: raw, name: full } = req.body || {};
    const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    const name = typeof full === "string" ? full.trim() : "";
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof password !== "string" ||
      password.length < 10 ||
      password.length > 128 ||
      (op === "signup" && (!name || name.length > 60))
    )
      return res.status(400).json({
        error: "Check your details. Passwords need 10–128 characters.",
      });
    let account;
    if (op === "signup") {
      const salt = randomBytes(16).toString("hex");
      account = {
        email,
        name,
        salt,
        hash: (await derive(password, salt)).toString("hex"),
      };
      try {
        await users.insertOne(account);
      } catch (e) {
        if (e.code === 11000)
          return res
            .status(409)
            .json({ error: "Email already registered. Please sign in." });
        throw e;
      }
    } else {
      account = await users.findOne({ email });
      const hash = await derive(password, account?.salt ?? randomBytes(16));
      if (
        !account?.hash ||
        !timingSafeEqual(hash, Buffer.from(account.hash, "hex"))
      )
        return res.status(401).json({ error: "Incorrect email or password." });
    }
    const user = { email, name: account.name };
    const token = randomBytes(32).toString("hex");
    await sessions.insertOne({
      _id: digest(token),
      user,
      expires: new Date(Date.now() + lifetime),
    });
    if (req.cookies.sid)
      await sessions.deleteOne({ _id: digest(req.cookies.sid) });
    res
      .cookie("sid", token, { ...options, maxAge: lifetime })
      .clearCookie("blflow", { ...options, sameSite: "lax" })
      .clearCookie("blgithub", options)
      .json({ user });
  },
);
app.use((err, req, res, next) => {
  res
    .status(err.status || 503)
    .json({ error: "Unable to process the request. Please try again." });
});
