import { randomUUID } from "node:crypto";
import { generate, model } from "./gemini.js";
import { chunkSize, maxBytes, types } from "./src/formats.js";
const day = 86400000;
export async function prepareMedia(db) {
  await Promise.all(
    ["evidence", "analysisLimits"].map((name) =>
      db
        .collection(name)
        .createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    ),
  );
  await db.collection("evidence").createIndex({ owner: 1 });
}
function matches(b, mime) {
  const hex = b.subarray(0, 8).toString("hex");
  return {
    "image/png": hex === "89504e470d0a1a0a",
    "image/jpeg": hex.startsWith("ffd8ff"),
    "image/webp":
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP",
    "video/mp4": b.toString("ascii", 4, 8) === "ftyp",
    "video/webm": hex.startsWith("1a45dfa3"),
  }[mime];
}
export async function media(req, res, db, owner, scope = "", view) {
  const { op, id } = req.query,
    store = db.collection("evidence");
  const fail = (status, error) => res.status(status).json({ error });
  if (op === "capabilities" && req.method === "GET")
    return res.json({
      gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model,
    });
  if (op === "start" && req.method === "POST") {
    const { size, mime } = req.body ?? {};
    if (
      !Number.isInteger(size) ||
      size < 16 ||
      size > maxBytes ||
      !types.includes(mime)
    )
      return fail(400, "Choose a supported file up to 12 MiB.");
    const [used] = await store
      .aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: "$size" },
            mine: { $sum: { $cond: [{ $eq: ["$owner", owner] }, "$size", 0] } },
            count: { $sum: { $cond: [{ $eq: ["$owner", owner] }, 1, 0] } },
          },
        },
      ])
      .toArray();
    if (
      used &&
      (used.total + size > 120 * 1024 * 1024 ||
        used.mine + size > 24 * 1024 * 1024 ||
        used.count >= 40)
    )
      return fail(
        413,
        "Evidence storage limit reached. Remove an old attachment or save text only.",
      );
    const key = randomUUID();
    await store.insertOne({
      _id: key,
      owner,
      scope,
      size,
      mime,
      received: 0,
      parts: {},
      expires: new Date(Date.now() + day),
    });
    return res.json({ id: key });
  }
  if (typeof id !== "string" || !/^[-a-f0-9]{36}$/.test(id))
    return fail(404, "Attachment not found.");
  const key = { _id: id, owner };
  if (scope && !view.issues.some((i) => i.evidence?.id === id))
    Object.assign(key, { scope, issue: { $exists: false } });
  const part = Number(req.query.part);
  const valid = Number.isInteger(part) && part >= 0 && part < 6;
  const projection = { size: 1, received: 1, mime: 1, issue: 1 };
  if (op === "part" && req.method === "GET" && valid)
    projection["parts." + part] = 1;
  const file = await store.findOne(key, { projection });
  if (!file) return fail(404, "Attachment expired or unavailable.");
  if (req.method === "DELETE" && !file.issue) {
    await store.deleteOne({ ...key, issue: { $exists: false } });
    return res.json({ removed: true });
  }
  if (op === "part" && valid && req.method === "PUT" && !file.issue) {
    const b = req.body;
    if (
      !Buffer.isBuffer(b) ||
      file.received !== part * chunkSize ||
      !b.length ||
      b.length !== Math.min(chunkSize, file.size - file.received) ||
      (!part && !matches(b, file.mime))
    )
      return fail(400, "Invalid file format or incomplete upload.");
    const saved = await store.updateOne(
      { ...key, received: file.received, issue: { $exists: false } },
      { $set: { ["parts." + part]: b }, $inc: { received: b.length } },
    );
    return saved.matchedCount
      ? res.json({ ok: true })
      : fail(409, "Please restart the upload.");
  }
  if (file.size !== file.received) return fail(400, "Upload not complete.");
  if (op === "part" && valid && req.method === "GET" && file.parts?.[part]) {
    return res
      .type("application/octet-stream")
      .send(Buffer.from(file.parts[part].value()));
  }
  if (op === "analyze" && req.method === "POST") {
    if (!process.env.GEMINI_API_KEY?.trim())
      return fail(503, "Gemini is offline. Choose on-device analysis.");
    if (
      req.body?.consent !== true ||
      typeof req.body.context !== "string" ||
      req.body.context.length > 500
    )
      return fail(400, "Review the sharing notice and try again.");
    for (const [name, max] of [
      [owner, 5],
      ["global", 30],
    ]) {
      const _id = name + "-" + Math.floor(Date.now() / day);
      const quota = await db.collection("analysisLimits").findOneAndUpdate(
        { _id },
        {
          $inc: { calls: 1 },
          $setOnInsert: { expires: new Date(Date.now() + day * 2) },
        },
        { upsert: true, returnDocument: "after" },
      );
      if (quota.calls > max)
        return fail(429, "Daily limit reached. Use on-device analysis.");
    }
    const full = await store.findOne(key);
    if (!full) return fail(404, "Attachment expired.");
    const bytes = Buffer.concat(
      Array.from({ length: Math.ceil(file.size / chunkSize) }, (_, i) =>
        Buffer.from(full.parts[i].value()),
      ),
    );
    try {
      return res.json(await generate(file, bytes, req.body.context));
    } catch (e) {
      if (e.providerStatus === 403 || e.providerStatus === 401)
        return fail(502, "Gemini access was denied. Use on-device analysis.");
      if (e.providerStatus === 400)
        return fail(
          502,
          "Gemini rejected the request. Check the file or use on-device analysis.",
        );
      if (e.providerStatus === 404)
        return fail(502, "Gemini model unavailable. Use on-device analysis.");
      if (e.name === "TimeoutError")
        return fail(
          504,
          "Gemini timed out. Try a shorter recording or on-device analysis.",
        );
      return fail(
        e.quota ? 429 : 502,
        e.quota
          ? "Gemini quota reached. Try on-device analysis."
          : "Gemini could not return a complete report. Try on-device analysis.",
      );
    }
  }
  return fail(400, "Invalid evidence request.");
}
