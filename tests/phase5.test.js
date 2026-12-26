import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import app, { disconnect } from "../api/index.js";
import { collaboration } from "./flow.js";
import { github, mapped } from "../src/github.js";
import { csv, metrics } from "../src/metrics.js";
test("Team isolation, invites, access, events, notes, GitHub uniqueness and cleanup", async (t) => {
  const mongo = await MongoMemoryServer.create({
    binary: { version: "8.3.16" },
  });
  process.env.MONGODB_URI = mongo.getUri();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  t.after(async () => {
    server.close();
    await disconnect();
    await mongo.stop();
  });
  process.env.BREVO_API_KEY = "test";
  process.env.BREVO_SENDER_EMAIL = "sender@example.invalid";
  const transport = globalThis.fetch;
  let message;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith("http://127.0.0.1:")) return transport(url, options);
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    message = JSON.parse(options.body);
    return Response.json({ messageId: "mock" });
  });
  await collaboration(
    "http://127.0.0.1:" + server.address().port + "/api",
    () => message,
  );
});
test("GitHub requests stay on GitHub, omit cookies and handle PRs, imports, writes, and rate limits", async (t) => {
  const repo = "org/repo",
    row = { title: "Example", body: null, number: 4, state: "open" };
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(url.startsWith("https://api.github.com/repos/org/repo/issues"));
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    requests.push(options.method);
    return url.endsWith("/9")
      ? new Response(null, { status: 403 })
      : Response.json(url.includes("?") ? [row, { pull_request: {} }] : row);
  });
  await assert.rejects(github("../repo"));
  assert.equal((await github(repo)).rows.length, 1);
  assert.equal(mapped(repo, row).description, "");
  assert.equal(mapped(repo, row, { status: "Resolved" }).status, "Open");
  assert.equal(mapped(repo, row, { status: "In review" }).status, "In review");
  assert.equal(mapped(repo, { ...row, state: "closed" }).status, "Resolved");
  await github(repo, "mock", 0, { title: "test" });
  await github(repo, "mock", 4, { state: "closed" });
  await assert.rejects(github(repo, "", 9), /permissions/);
  assert.deepEqual(requests, ["GET", "POST", "PATCH", "GET"]);
});
test("Analytics windows, median, overdue, workload, formula escaping", () => {
  const now = Date.now();
  const m = metrics(
    [
      { created: now - 1e10, status: "Open", due: "2020-01-01" },
      ...[1, 3].map((h) => ({
        created: now - h * 3600000,
        closed: now,
        status: "Resolved",
      })),
    ],
    7,
    now,
  );
  assert.deepEqual(
    [m.opened, m.resolved, m.median, m.active, m.overdue.length, m.ages[3]],
    [2, 2, 2, 1, 1, 1],
  );
  assert.equal(m.people[0][0], "Unassigned");
  assert.equal(csv([["=2+2", 'a"b']]), '"\'=2+2","a""b"');
});

test("Duplicate display names require a member ID and cannot spoof the assignee", async () => {
  const { assign } = await import("../collaboration.js");
  const members = [
    { name: "Alex", key: "first" },
    { name: "Alex", key: "second" },
  ];
  assert.throws(
    () => assign({ assignee: "Alex" }, members),
    /current team member/,
  );
  assert.deepEqual(
    assign({ assigneeId: "second", assignee: "Other" }, members),
    { assigneeId: "second", assignee: "Alex" },
  );
  assert.deepEqual(assign({ assigneeId: "" }, members), {
    assigneeId: "",
    assignee: "",
  });
});
