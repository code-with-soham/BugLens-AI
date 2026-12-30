import { randomUUID } from "node:crypto";
const actions = new Set(["button", "link", "click", "up", "down", "history"]);
const ttl = 86400000;
export function validReplay(input) {
  if (
    !input ||
    typeof input.token !== "string" ||
    !/^[-a-f0-9]{36}$/.test(input.token) ||
    Object.keys(input).length !== 2 ||
    !Array.isArray(input.actions) ||
    !input.actions.length ||
    input.actions.length > 24
  )
    return false;
  let prior = 120;
  for (const row of input.actions) {
    if (!Array.isArray(row) || row.length !== 3) return false;
    const [age, type, zone] = row;
    if (
      !Number.isInteger(age) ||
      age < 0 ||
      age > prior ||
      !actions.has(type) ||
      !Number.isInteger(zone) ||
      zone < 0 ||
      zone > 9 ||
      (zone && !["click", "button", "link"].includes(type))
    )
      return false;
    prior = age;
  }
  return true;
}
export async function prepareReplays(db) {
  const store = db.collection("replays");
  await store.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await store.createIndex({ monitor: 1, generation: 1 });
}

export async function saveReplay(db, doc, fingerprint, input) {
  if (!doc || !doc.replayToken || doc.replayToken !== input.token) return;
  const store = db.collection("replays");
  const monitor = doc._id,
    generation = doc.replayToken,
    seq = doc.state.version;
  const _id = generation + "-" + fingerprint;
  const at = Date.now();
  // Accept only the newest occurrence, even when requests finish out of order.
  try {
    await store.replaceOne(
      { _id, seq: { $lt: seq } },
      {
        _id,
        monitor,
        generation,
        fingerprint,
        seq,
        at,
        expires: new Date(at + ttl),
        actions: input.actions,
      },
      { upsert: true },
    );
  } catch (e) {
    if (e.code === 11000) return;
    throw e;
  }
  const current = await db
    .collection("monitors")
    .updateOne(
      { _id: monitor, replayToken: generation },
      { $inc: { "state.version": 1 } },
    );
  if (!current.matchedCount) {
    await store.deleteOne({ _id });
    return;
  }
  if (doc.groups.length === 50)
    await store.deleteMany({
      monitor,
      generation,
      seq: { $lt: seq },
      fingerprint: { $nin: doc.groups.map((g) => g.fingerprint) },
    });
}
export async function attachReplays(db, doc) {
  if (!doc.replayToken) return;
  const rows = await db
    .collection("replays")
    .find({
      monitor: doc._id,
      generation: doc.replayToken,
      expires: { $gt: new Date() },
      fingerprint: { $in: doc.groups.map((g) => g.fingerprint) },
    })
    .toArray();
  for (const g of doc.groups) {
    const item = rows.find(
      (r) => r.fingerprint === g.fingerprint && r.at >= g.first,
    );
    if (item)
      g.replay = { at: item.at, expires: item.expires, actions: item.actions };
  }
}
export async function configureReplay(db, _id, enabled) {
  const store = db.collection("monitors");
  if (enabled) {
    await store.updateOne(
      { _id, replayToken: { $exists: false } },
      { $set: { replayToken: randomUUID() }, $inc: { "state.version": 1 } },
    );
  } else {
    const before = await store.findOneAndUpdate(
      { _id },
      { $unset: { replayToken: 1 }, $inc: { "state.version": 1 } },
      { projection: { replayToken: 1 } },
    );
    if (before?.replayToken)
      await db
        .collection("replays")
        .deleteMany({ monitor: _id, generation: before.replayToken });
  }
}
export async function removeMonitor(db, _id) {
  const doc = await db
    .collection("monitors")
    .findOneAndDelete({ _id }, { projection: { replayToken: 1 } });
  if (doc?.replayToken)
    await db
      .collection("replays")
      .deleteMany({ monitor: _id, generation: doc.replayToken });
}
