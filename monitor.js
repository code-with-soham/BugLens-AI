import {
  validReplay,
  saveReplay,
  configureReplay,
  attachReplays,
  removeMonitor,
} from "./replays.js";
import { investigate } from "./investigation.js";
import { createHash, randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import express from "express";
import { stream } from "./teams.js";

const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const monitorId = (owner, id) => hash([owner, id]);
const validPosition = (n) => Number.isInteger(n) && n >= 0 && n <= 100000000;
export function normalize(body) {
  const { kind, category, type, source, line, column, release, environment } =
    body || {};
  if (
    !["error", "rejection"].includes(kind) ||
    ![
      "Property access",
      "Invalid call",
      "Undefined variable",
      "Network failure",
      "Stack overflow",
      "Parsing failure",
      "Exception",
    ].includes(category) ||
    ![
      "TypeError",
      "ReferenceError",
      "RangeError",
      "SyntaxError",
      "URIError",
      "EvalError",
      "Error",
    ].includes(type) ||
    typeof source !== "string" ||
    !/^(unknown|[\w.-]{1,72}\.[cm]?js)$/i.test(source) ||
    !validPosition(line) ||
    !validPosition(column) ||
    typeof release !== "string" ||
    !/^[\w.-]{1,40}$/.test(release) ||
    !["production", "staging", "development"].includes(environment)
  )
    return null;
  const fingerprint = hash([
    kind,
    type,
    category,
    source,
    line,
    column,
    environment,
    release,
  ]).slice(0, 20);
  return {
    fingerprint,
    kind,
    type,
    category,
    source,
    line,
    column,
    release,
    environment,
  };
}
// One atomic document per project. No raw event log or read-modify-write race.
async function record(collection, filter, event, replay) {
  const now = Date.now(),
    minute = Math.floor(now / 60000);
  const same = { $eq: ["$$g.fingerprint", event.fingerprint] };
  const counter = {
    $cond: [{ $eq: ["$minute", minute] }, { $add: ["$count", 1] }, 1],
  };
  const match = { ...filter, $expr: { $lte: [counter, 120] } };
  const pipeline = [
    {
      $set: {
        minute,
        count: counter,
        "state.version": { $add: ["$state.version", 1] },
        total: { $add: ["$total", 1] },
        history: {
          $slice: [
            {
              $concatArrays: [
                [{ minute, count: counter }],
                {
                  $filter: {
                    input: "$history",
                    as: "h",
                    cond: {
                      $and: [
                        { $gt: ["$$h.minute", minute - 60] },
                        { $ne: ["$$h.minute", minute] },
                      ],
                    },
                  },
                },
              ],
            },
            60,
          ],
        },
        groups: {
          $let: {
            vars: {
              old: {
                $arrayElemAt: [
                  { $filter: { input: "$groups", as: "g", cond: same } },
                  0,
                ],
              },
            },
            in: {
              $slice: [
                {
                  $concatArrays: [
                    [
                      {
                        ...event,
                        report: "$$old.report",
                        first: { $ifNull: ["$$old.first", now] },
                        last: now,
                        hits: { $add: [{ $ifNull: ["$$old.hits", 0] }, 1] },
                      },
                    ],
                    {
                      $filter: {
                        input: "$groups",
                        as: "g",
                        cond: { $not: [same] },
                      },
                    },
                  ],
                },
                50,
              ],
            },
          },
        },
      },
    },
  ];
  if (replay)
    return collection.findOneAndUpdate(match, pipeline, {
      returnDocument: "after",
      projection: {
        replayToken: 1,
        "state.version": 1,
        "groups.fingerprint": 1,
      },
    });
  return (await collection.updateOne(match, pipeline)).matchedCount;
}
export function installCollector(app, database) {
  const limit = rateLimit({ windowMs: 60000, limit: 180 });
  const parse = express.text({
    type: "text/plain",
    limit: "2kb",
    inflate: false,
  });
  app.post(
    "/api",
    (req, res, next) => {
      if (req.query.resource !== "collect") return next("route");
      if (!req.is("text/plain") || !req.get("origin"))
        return res.sendStatus(400);
      next();
    },
    limit,
    parse,
    async (req, res) => {
      let body;
      try {
        body = JSON.parse(req.body);
      } catch {
        return res.sendStatus(400);
      }
      const event = normalize(body);
      if (
        !event ||
        typeof body.key !== "string" ||
        !/^[a-f0-9-]{36}$/.test(body.key)
      )
        return res.sendStatus(400);
      const origin = req.get("origin");
      const db = await database();
      const replay = validReplay(body.replay) ? body.replay : null;
      const accepted = await record(
        db.collection("monitors"),
        { key: body.key, origin },
        event,
        replay,
      );
      if (!accepted) return res.sendStatus(403);
      if (replay) await saveReplay(db, accepted, event.fingerprint, replay);
      res
        .set("Access-Control-Allow-Origin", origin)
        .vary("Origin")
        .status(204)
        .end();
    },
  );
}
function parseOrigin(input) {
  try {
    const url = new URL(input);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return;
    if (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname))
    )
      return url.origin;
  } catch {}
}
export async function monitor(req, res, db, owner, admin, user) {
  const _id = monitorId(owner, req.query.id);
  const collection = db.collection("monitors");
  const { op } = req.query;
  if (req.method === "GET" && op === "watch")
    return stream(collection, { _id }, req, res);
  if (req.method === "POST") {
    if (!admin) return res.sendStatus(403);
    if (op === "replay") {
      if (typeof req.body?.enabled !== "boolean") return res.sendStatus(400);
      await configureReplay(db, _id, req.body.enabled);
    } else if (op === "investigate") {
      try {
        await investigate(db, _id, user, req.body);
      } catch (e) {
        if (e.safe) return res.status(e.status).json({ error: e.message });
        throw e;
      }
    } else if (op === "enable") {
      const origin = parseOrigin(req.body?.origin);
      if (!origin)
        return res.status(400).json({
          error: "Enter an HTTPS origin without a path, or HTTP localhost.",
        });
      try {
        await collection.insertOne({
          _id,
          key: randomUUID(),
          origin,
          state: { version: 1 },
          groups: [],
          history: [],
          total: 0,
        });
      } catch (e) {
        if (e.code === 11000) return res.sendStatus(409);
        throw e;
      }
    } else if (op === "disable") await removeMonitor(db, _id);
    else if (op === "rotate")
      await collection.updateOne(
        { _id },
        { $set: { key: randomUUID() }, $inc: { "state.version": 1 } },
      );
    else if (op === "test") {
      const event = normalize({
        type: "TypeError",
        category: "Property access",
        kind: "error",
        source: "checkout.js",
        line: 42,
        column: 9,
        environment: "development",
        release: "sample",
      });
      if (
        !(await record(
          collection,
          { _id },
          {
            ...event,
            sample: true,
            fingerprint: "sample-" + event.fingerprint,
          },
        ))
      )
        return res.sendStatus(429);
    } else return res.sendStatus(400);
  } else if (req.method !== "GET") return res.sendStatus(405);
  const doc = await collection.findOne({ _id });
  if (!doc) return res.json({ admin });
  if (!admin) {
    delete doc.key;
    delete doc.replayToken;
  } else await attachReplays(db, doc);
  delete doc.analysisLock;
  delete doc._id;
  return res.json({ ...doc, admin });
}
