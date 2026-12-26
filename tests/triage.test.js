import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import app, { disconnect } from "../api/index.js";
import { analyzeIssue, prepareReport } from "../triage.js";
import { sample } from "../src/handoff.js";
import { triageFlow } from "./triageFlow.js";
const answer = (report, finishReason = "STOP") =>
  Response.json({
    candidates: [
      { finishReason, content: { parts: [{ text: JSON.stringify(report) }] } },
    ],
  });
test("Report generation rejects unsupported priorities, malformed recommendations and truncation", async () => {
  for (const overrides of [
    { priority: "Urgent" },
    { tests: [] },
    { fixes: [123] },
    { investigation: "unknown" },
    { summary: " " },
  ])
    await assert.rejects(
      analyzeIssue(sample, async () =>
        answer({ ...sample.report, ...overrides }),
      ),
    );
  await assert.rejects(
    analyzeIssue(sample, async () => answer(sample.report, "MAX_TOKENS")),
  );
  await assert.rejects(
    analyzeIssue(sample, async () => new Response(null, { status: 429 })),
    { quota: true },
  );
});
test("Consent, report storage, cache, reviewed priority, invalidation and cleanup", async (t) => {
  const mongo = await MongoMemoryServer.create({
    binary: { version: "8.3.16" },
  });
  process.env.MONGODB_URI = mongo.getUri();
  process.env.GEMINI_API_KEY = "mock";
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  t.after(async () => {
    server.close();
    await disconnect();
    await mongo.stop();
  });
  const transport = globalThis.fetch;
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (url, args) => {
    if (url.startsWith("http://127.0.0.1:")) return transport(url, args);
    assert.ok(url.startsWith("https://generativelanguage.googleapis.com/"));
    requests++;
    const input = JSON.parse(args.body).contents[0].parts[0].text;
    assert.deepEqual(
      Object.keys(JSON.parse(input.split("Issue JSON follows:\n")[1])),
      ["title", "description"],
    );
    assert.ok(!input.includes("Private comment for test"));
    return answer(sample.report);
  });
  const out = await triageFlow(
    "http://127.0.0.1:" + server.address().port + "/api",
  );
  assert.equal(out.priority, "High");
  await assert.rejects(
    prepareReport(
      { collection: () => ({ updateOne: async () => ({ matchedCount: 0 }) }) },
      {},
      { issues: [sample].map((i) => ({ ...i, report: null })) },
      sample.id,
      { consent: true },
    ),
    { status: 429 },
  );
  assert.equal(requests, 1);
});
