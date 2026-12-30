import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import app, { disconnect } from "../api/index.js";
import { monitorFlow } from "./monitorFlow.js";
import { localReport, incidentText, impacts } from "../src/incidents.js";
import { diagnose } from "../investigation.js";
const group = {
  type: "TypeError",
  category: "Property access",
  kind: "error",
  source: "app.js",
  line: 10,
  column: 20,
  release: "1.0",
  environment: "production",
  hits: 6,
  first: 100,
  last: 200,
};
const example = localReport(group);
const answer = (fields = {}) =>
  Response.json({
    candidates: [
      {
        finishReason: "STOP",
        content: {
          parts: [{ text: JSON.stringify({ ...example, ...fields }) }],
        },
      },
    ],
  });
test("local severity considers impact, recurrence and environment, export has evidence and suggested fix", () => {
  assert.equal(example.severity, "Medium");
  assert.equal(
    localReport({ ...group, environment: "development" }).severity,
    "Low",
  );
  assert.deepEqual(
    impacts.map((i) => localReport(group, i).severity),
    ["Medium", "Low", "Medium", "High", "Critical"],
  );
  for (const category of [
    "Property access",
    "Network failure",
    "Invalid call",
    "Undefined variable",
    "Stack overflow",
    "Parsing failure",
    "Exception",
  ]) {
    const report = localReport({ ...group, category });
    const text = incidentText("abc", report);
    for (const field of [
      "Fingerprint #abc",
      "app.js:10:20",
      "6 events",
      report.hypothesis,
      report.check,
      report.code,
      report.test,
    ])
      assert.ok(text.includes(field));
  }
});
test("invalid provider responses and unsupported critical claims are rejected", async () => {
  for (const change of [
    { severity: "Critical" },
    { severity: "P0" },
    { code: "" },
    { fix: 123 },
    { test: "a".repeat(900) },
  ])
    await assert.rejects(
      diagnose(example.snapshot, async () => answer(change)),
    );
});
test("owner investigations require consent, use stored sanitized events, survive repeated errors and recover from quota failures", async (t) => {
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
  const real = globalThis.fetch;
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async (url, args) => {
    if (url.startsWith("http://127.0.0.1:")) return real(url, args);
    attempts++;
    assert.match(url, /^https:\/\/generativelanguage.googleapis.com\//);
    const input = JSON.parse(
      JSON.parse(args.body).contents[0].parts[0].text.split(
        "Event JSON follows:\n",
      )[1],
    );
    assert.deepEqual(Object.keys(input), Object.keys(example.snapshot));
    assert.equal(input.source, "app.js");
    assert.equal(input.impact, "Unknown");
    if (attempts === 2) return new Response(null, { status: 429 });
    return answer();
  });
  await monitorFlow(
    "http://127.0.0.1:" + server.address().port + "/api",
    async ({ call, path, report, send }) => {
      const op = path + "&op=investigate",
        body = {
          fingerprint: report.groups[1].fingerprint,
          impact: "Unknown",
          source: "injected.js",
          consent: true,
        };
      await call(op, { ...body, consent: false }, 400);
      await call(op, { ...body, fingerprint: "missing" }, 404);
      await call(op, { ...body, impact: "arbitrary text" }, 400);
      await call("resource=monitor&id=2&op=investigate", body, 403);
      assert.equal(attempts, 0);
      const first = await call(op, body);
      const stored = first.groups[1].report;
      assert.equal(stored.snapshot.hits, 6);
      assert.equal(stored.code, example.code);
      assert.ok(!first.analysisLock);
      await call(op, body);
      assert.equal(attempts, 1);
      await send();
      let latest = await call(path);
      assert.deepEqual(latest.groups[0].report, stored);
      await call(op, body, 429);
      latest = await call(op, body);
      assert.equal(latest.groups[0].report.snapshot.hits, 7);
      assert.equal(attempts, 3);
    },
  );
});
