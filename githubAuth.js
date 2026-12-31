import { regressionFix } from "./regressionFix.js";
import { createHash, randomBytes } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { gitPath, gitError } from "./src/gitRoutes.js";
const callback = () =>
  process.env.GITHUB_CALLBACK_URL ||
  "https://buglens-ai-sk.vercel.app/api?resource=github&op=callback";
const configured = () =>
  Boolean(
    process.env.GITHUB_CLIENT_ID?.trim() &&
    process.env.GITHUB_CLIENT_SECRET?.trim(),
  );
const secret = () =>
  createHash("sha256")
    .update(
      "BugLens GitHub session v1\0" + process.env.GITHUB_CLIENT_SECRET.trim(),
    )
    .digest();
const random = () => randomBytes(32).toString("base64url");
const api = "https://api.github.com";
const http = (path, token) =>
  fetch(api + path, {
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "User-Agent": "BugLens-AI",
    },
    signal: AbortSignal.timeout(16000),
    redirect: "error",
  });
async function identity(path, token) {
  const r = await http(path, token);
  if (!r.ok) throw Error();
  return r.json();
}
export async function prepareGitHub(db) {
  await db
    .collection("users")
    .createIndex({ githubId: 1 }, { unique: true, sparse: true });
  await db
    .collection("githubFlows")
    .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
}
export function githubAuth(database, digest, options, lifetime) {
  const flowCookie = { ...options, sameSite: "lax" };
  return async (req, res, next) => {
    if (req.query.resource !== "github") return next();
    const { op } = req.query;
    const active = async (db, sid) =>
      sid &&
      db
        .collection("sessions")
        .findOne({ _id: sid, expires: { $gt: new Date() } });
    const sid = req.cookies.sid && digest(req.cookies.sid);
    if (op === "callback" && req.method === "GET") {
      const fail = (reason) => res.redirect("/#github-error/" + reason);
      res.clearCookie("blflow", flowCookie);
      if (
        !configured() ||
        !req.cookies.blflow ||
        typeof req.query.state !== "string"
      )
        return fail("expired");
      try {
        const db = await database();
        const flow = await db.collection("githubFlows").findOneAndDelete({
          _id: digest(req.cookies.blflow),
          state: req.query.state,
          expires: { $gt: new Date() },
        });
        if (!flow) return fail("expired");
        if (typeof req.query.code !== "string" || !req.query.code)
          return fail("cancelled");
        const exchange = await fetch(
          "https://github.com/login/oauth/access_token",
          {
            method: "POST",
            headers: { Accept: "application/json" },
            body: new URLSearchParams({
              client_id: process.env.GITHUB_CLIENT_ID.trim(),
              client_secret: process.env.GITHUB_CLIENT_SECRET.trim(),
              code: req.query.code,
              redirect_uri: callback(),
              code_verifier: flow.verifier,
            }),
            redirect: "error",
            signal: AbortSignal.timeout(15000),
          },
        );
        const grant = await exchange.json();
        const token = grant.access_token;
        if (!exchange.ok || !token) return fail("expired");
        const profile = await identity("/user", token);
        if (!Number.isSafeInteger(profile.id) || !profile.login)
          return fail("profile");
        const githubId = String(profile.id),
          users = db.collection("users");
        let account = await users.findOne({ githubId });
        if (flow.sid) {
          const existing = await active(db, flow.sid);
          if (!existing) return fail("expired");
          if (account && account.email !== existing.user.email)
            return fail("linked");
          account = await users.findOneAndUpdate(
            {
              email: existing.user.email,
              $or: [{ githubId }, { githubId: { $exists: false } }],
            },
            { $set: { githubId } },
            { returnDocument: "after" },
          );
          if (!account) return fail("linked");
        } else if (!account) {
          const emails = await identity("/user/emails", token);
          const address =
            emails.find((e) => e.verified && e.primary) ||
            emails.find((e) => e.verified);
          if (!address?.email) return fail("email");
          const email = address.email.toLowerCase();
          if (await users.findOne({ email })) return fail("existing");
          account = {
            email,
            githubId,
            name: (profile.name?.trim() || profile.login).slice(0, 60),
          };
          await users.insertOne(account);
        }
        const user = { name: account.name, email: account.email };
        const raw = random(),
          sessionId = digest(raw);
        const seconds = Math.min(grant.expires_in || 28800, 28800);
        const sealed = await new EncryptJWT({
          token,
          login: profile.login,
          githubId,
        })
          .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
          .setSubject(sessionId)
          .setExpirationTime(Math.floor(Date.now() / 1000) + seconds)
          .encrypt(secret());
        await db.collection("sessions").insertOne({
          _id: sessionId,
          user,
          expires: new Date(Date.now() + lifetime),
        });
        if (flow.sid)
          await db.collection("sessions").deleteOne({ _id: flow.sid });
        res.cookie("sid", raw, { ...options, maxAge: lifetime });
        res.cookie("blgithub", sealed, { ...options, maxAge: seconds * 1000 });
        return res.redirect("/#github-connected");
      } catch (e) {
        return fail(e.code === 11000 ? "linked" : "provider");
      }
    }
    const db = sid && process.env.MONGODB_URI ? await database() : null;
    const session = db && (await active(db, sid));
    let auth;
    if (session && configured() && req.cookies.blgithub) {
      try {
        const { payload } = await jwtDecrypt(req.cookies.blgithub, secret(), {
          subject: sid,
          keyManagementAlgorithms: ["dir"],
          contentEncryptionAlgorithms: ["A256GCM"],
        });
        // The session and the current account link must both match this grant.
        if (
          typeof payload.githubId === "string" &&
          (await db
            .collection("users")
            .findOne(
              { email: session.user.email, githubId: payload.githubId },
              { projection: { _id: 1 } },
            ))
        )
          auth = payload;
      } catch {}
    }
    if (req.method === "GET" && op === "status") {
      const slug = process.env.GITHUB_APP_SLUG?.trim();
      const account = session
        ? await db
            .collection("users")
            .findOne(
              { email: session.user.email },
              { projection: { githubId: 1, hash: 1 } },
            )
        : null;
      return res.json({
        configured: configured(),
        login: auth?.login,
        linked: !!account?.githubId,
        canUnlink: !!(account?.hash && account.githubId),
        install:
          slug && /^[\w-]+$/.test(slug)
            ? "https://github.com/apps/" + slug + "/installations/new"
            : undefined,
      });
    }
    if (req.method !== "POST") return res.sendStatus(405);
    if (op === "start") {
      if (!configured() || !process.env.MONGODB_URI)
        return res
          .status(503)
          .json({ error: "GitHub sign-in is awaiting server setup." });
      if (!!session !== !!req.body?.link)
        return res
          .status(409)
          .json({ error: "Your session changed. Reload before continuing." });
      const state = random(),
        nonce = random(),
        verifier = random();
      await (await database()).collection("githubFlows").insertOne({
        _id: digest(nonce),
        state,
        verifier,
        sid: session ? sid : null,
        expires: new Date(Date.now() + 600000),
      });
      res.cookie("blflow", nonce, { ...flowCookie, maxAge: 600000 });
      const params = new URLSearchParams({
        client_id: process.env.GITHUB_CLIENT_ID.trim(),
        state,
        redirect_uri: callback(),
        prompt: "select_account",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
      });
      return res.json({
        url: "https://github.com/login/oauth/authorize?" + params,
      });
    }
    if (!session) return res.sendStatus(401);
    if (op === "fix") return regressionFix(db, session.user, req.body, res);
    if (op === "unlink") {
      const removed = await db
        .collection("users")
        .updateOne(
          { email: session.user.email, hash: { $exists: true } },
          { $unset: { githubId: 1 } },
        );
      if (!removed.matchedCount)
        return res
          .status(409)
          .json({ error: "GitHub is your only sign-in method." });
      await db
        .collection("sessions")
        .deleteMany({ "user.email": session.user.email, _id: { $ne: sid } });
      return res.clearCookie("blgithub", options).json({});
    }
    if (op !== "read") return res.sendStatus(404);
    if (!auth) return res.status(401).json({ error: gitError(401) });
    let path;
    try {
      path = gitPath(req.body);
    } catch {
      return res.sendStatus(400);
    }
    try {
      const r = await http(path, auth.token);
      if (!r.ok) {
        if (r.status === 401) res.clearCookie("blgithub", options);
        return res.status(r.status).json({ error: gitError(r.status) });
      }
      const data = await r.json();
      if (req.body.op === "tree" && data.tree?.length > 12000) {
        data.tree = data.tree.slice(0, 12000);
        data.truncated = true;
      }
      return res.json(data);
    } catch {
      return res
        .status(502)
        .json({ error: "GitHub did not respond. Please retry." });
    }
  };
}
