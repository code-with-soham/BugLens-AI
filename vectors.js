import { createHash } from "node:crypto";
import { cosine, issueText, pairs, threshold } from "./src/similarity.js";
export const dimensions = 768,
  model = "gemini-embedding-2",
  index = "buglens_text_v1";
export const definition = {
  fields: [
    {
      type: "vector",
      path: "embedding",
      numDimensions: dimensions,
      similarity: "cosine",
    },
    { type: "filter", path: "tenant" },
    { type: "filter", path: "project" },
  ],
};
const hash = (text) => createHash("sha256").update(text).digest("hex");
const cacheKey = (owner, id) => hash(owner) + "-" + id;
const fail = (status, message) => {
  throw Object.assign(Error(message), { safe: true, status });
};
export async function indexState(col) {
  try {
    await col.createIndex({ tenant: 1, project: 1 });
    const existing = (await col.listSearchIndexes(index).toArray())[0];
    if (existing)
      return existing.queryable
        ? "ready"
        : existing.status === "FAILED"
          ? "failed"
          : "building";
    await col.createSearchIndex({
      name: index,
      type: "vectorSearch",
      definition,
    });
    return "building";
  } catch (e) {
    return e.code === 13
      ? "permission"
      : e.code === 68
        ? "building"
        : "unavailable";
  }
}
export async function embed(texts, transport = fetch) {
  const requests = texts.map((text) => ({
    model: "models/" + model,
    content: {
      parts: [{ text: "task: sentence similarity | query: " + text }],
    },
    outputDimensionality: dimensions,
  }));
  const r = await transport(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      model +
      ":batchEmbedContents",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY?.trim(),
      },
      body: JSON.stringify({ requests }),
      signal: AbortSignal.timeout(25000),
    },
  );
  if (r.status === 429)
    fail(429, "Gemini quota reached. Switch to on-device matching.");
  if (!r.ok)
    fail(
      502,
      "Gemini rejected the embedding request (" +
        r.status +
        "). Use on-device matching.",
    );
  const data = await r.json();
  const vectors = data.embeddings?.map((e) => e.values);
  if (
    vectors?.length !== texts.length ||
    vectors.some(
      (a) =>
        !Array.isArray(a) ||
        a.length !== dimensions ||
        !a.every(Number.isFinite) ||
        !a.some((x) => x !== 0),
    )
  )
    fail(502, "Gemini returned incomplete embeddings.");
  return vectors;
}
async function reserve(db, tenant, n) {
  const day = 86400000;
  for (const [scope, limit] of [
    [tenant, 100],
    ["all", 500],
  ]) {
    const quota = await db.collection("analysisLimits").findOneAndUpdate(
      { _id: "vector-" + scope + "-" + Math.floor(Date.now() / day) },
      {
        $inc: { calls: n },
        $setOnInsert: { expires: new Date(Date.now() + 2 * day) },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (quota.calls > limit)
      fail(429, "Daily embedding limit reached. Use on-device matching.");
  }
}
export function pipeline(tenant, project, queryVector, count) {
  return [
    {
      $vectorSearch: {
        index,
        path: "embedding",
        queryVector,
        exact: true,
        limit: count,
        filter: { tenant, ...(project ? { project } : {}) },
      },
    },
    {
      $project: {
        _id: 0,
        issue: 1,
        fingerprint: 1,
        score: { $meta: "vectorSearchScore" },
      },
    },
  ];
}
export async function removeVector(db, owner, id) {
  await db.collection("issueVectors").deleteOne({ _id: cacheKey(owner, id) });
}
export async function similar(db, owner, state, body, transport = fetch) {
  const { mode, query = "", project = "", exclude = "", consent } = body || {};
  if (
    !["search", "duplicates", "draft"].includes(mode) ||
    typeof project !== "string" ||
    typeof exclude !== "string" ||
    typeof query !== "string" ||
    query.length > 1300 ||
    (mode !== "duplicates" && !query.trim()) ||
    (project && !state.projects.some((p) => p.id === project))
  )
    fail(400, "Check the query and project.");
  if (consent !== true)
    fail(400, "Confirm sharing issue text with Gemini first.");
  if (!process.env.GEMINI_API_KEY?.trim() && transport === fetch)
    fail(503, "Gemini is unavailable. Use on-device matching.");
  const rows = state.issues.filter(
    (i) =>
      (!project || i.project === project) &&
      i.id !== exclude &&
      (mode === "search" || !i.duplicateOf),
  );
  if (rows.length > 200)
    fail(413, "Select a smaller project of up to 200 issues.");
  const tenant = hash(owner),
    col = db.collection("issueVectors");
  const status = await indexState(col);
  const result = {
    status,
    model,
    engine: "none",
    count: rows.length,
    matches: [],
  };
  if (!rows.length || (mode === "duplicates" && rows.length < 2)) return result;
  const cached = await col
    .find({ tenant, ...(project ? { project } : {}) })
    .toArray();
  const byId = new Map(cached.map((v) => [v.issue, v]));
  const docs = rows.map((i) => ({
    _id: cacheKey(owner, i.id),
    tenant,
    project: i.project,
    issue: i.id,
    fingerprint: hash(model + ":v1:" + issueText(i)),
  }));
  const missing = docs.filter((d) => {
    const c = byId.get(d.issue);
    return !c || c.fingerprint !== d.fingerprint || c.project !== d.project;
  });
  const todo = missing.slice(0, 25);
  const more = missing.length > todo.length;
  const texts = todo.map((d) => issueText(rows.find((i) => i.id === d.issue)));
  const ask = mode !== "duplicates" && !more;
  if (ask) texts.push(query.trim());
  let vectors = [];
  if (texts.length) {
    await reserve(db, tenant, texts.length);
    vectors = await embed(texts, transport);
  }
  if (todo.length) {
    await col.bulkWrite(
      todo.map((d, i) => {
        const doc = { ...d, embedding: vectors[i] };
        byId.set(d.issue, doc);
        return {
          replaceOne: {
            filter: { _id: d._id },
            replacement: doc,
            upsert: true,
          },
        };
      }),
    );
  }
  result.indexed = todo.length;
  if (more) return { ...result, remaining: missing.length - todo.length };
  const vector = (i) => byId.get(i.id).embedding;
  if (mode === "duplicates") {
    result.engine = "pairs";
    result.matches = pairs(rows, (a, b) => cosine(vector(a), vector(b)));
    return result;
  }
  const q = vectors.at(-1),
    scores = new Map();
  if (status === "ready") {
    try {
      const found = await col
        .aggregate(pipeline(tenant, project, q, rows.length + 1))
        .toArray();
      const valid = new Map(docs.map((d) => [d.issue, d.fingerprint]));
      for (const hit of found)
        if (
          valid.has(hit.issue) &&
          valid.get(hit.issue) === hit.fingerprint &&
          Number.isFinite(hit.score)
        )
          scores.set(hit.issue, Math.min(1, 2 * hit.score - 1));
    } catch {
      result.status = "query-error";
    }
  }
  result.atlasHits = scores.size;
  result.engine =
    scores.size === rows.length ? "atlas" : scores.size ? "hybrid" : "cosine";
  const ranked = rows
    .map((i) => ({ id: i.id, score: scores.get(i.id) ?? cosine(q, vector(i)) }))
    .filter((x) => x.score >= 0.35)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
  result.matches = ranked
    .filter((x) => x.score >= threshold)
    .slice(0, mode === "draft" ? 3 : 12);
  if (mode === "search")
    result.broader = ranked.filter((x) => x.score < threshold);
  return result;
}
