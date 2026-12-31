import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, example, delta, investigate } from "../src/regression.js";
import { regressionFix } from "../regressionFix.js";
import { gitPath } from "../src/gitRoutes.js";
const js = (text) => ({ path: "a.ts", ext: ".ts", text });
test("line moves, duplicates and edits compare as a multiset without exposing source", () => {
  const src = "if(privateAmount === NaN) stop();";
  const { rows } = delta(js(src), js("\n" + src + src));
  assert.deepEqual(
    rows.map((f) => f.state),
    ["Existing", "New"],
  );
  assert.ok(!JSON.stringify(rows).includes("privateAmount"));
  assert.equal(
    delta(js(src), js("if (total === NaN) stop()")).rows[1].state,
    "Cleared",
  );
});
test("invalid syntax never clears earlier issues or implies new code from unknown baseline", () => {
  const broken = js("if ("),
    bad = js("if(x=y)go()");
  assert.deepEqual(
    delta(bad, broken).rows.map((f) => f.rule),
    ["parse"],
  );
  assert.equal(delta(broken, bad).rows[0].state, "Uncertain");
});
test("sample compares both CI and code and caps risk", async () => {
  const result = await example();
  assert.equal(result.score, 100);
  assert.equal(result.risk, "High");
  assert.equal(result.rows.filter((f) => f.state === "New").length, 3);
  assert.equal(result.rows.filter((f) => f.state === "Cleared").length, 1);
});
const commit = (sha) => ({ sha, tree: { sha } });
const file = (path, sha) => ({ path, sha, type: "blob", size: 1 });
const fake =
  (left, right, extra = {}) =>
  async (op, id) => {
    if (op === "tree") return { tree: id === "a" ? left : right, ...extra };
    if (op === "checks")
      return {
        check_runs: [
          { name: "build", conclusion: id === "a" ? "failure" : "success" },
        ],
      };
    if (op === "status") return { statuses: [] };
    if (id === "bad") throw Error();
    return { encoding: "base64", content: btoa("x()") };
  };
const run = (read) => compare(read, commit("a"), commit("b"));
test("unchanged renames, deletions and failed blob reads are distinct from fixes", async () => {
  const r = await run(
    fake(
      [file("a.js", "x"), file("old.js", "y")],
      [file("b.js", "x"), file("c.js", "bad")],
    ),
  );
  assert.equal(r.renamed, 1);
  assert.equal(r.removed, 1);
  assert.equal(r.scanned, 0);
  assert.equal(r.risk, "Review");
  assert.deepEqual(
    r.rows.map((f) => [f.rule, f.state]),
    [["ci", "Cleared"]],
  );
});
test("truncated trees and batch limits remain visible", async () => {
  const files = Array.from({ length: 17 }, (_, i) => file(i + ".js", "good"));
  assert.equal((await run(fake([], files, { truncated: true }))).total, 0);
  const r = await run(fake([], files));
  assert.equal(r.scanned, 16);
  assert.equal(r.total, 17);
  assert.equal(r.risk, "Review");
});
test("first parent rather than history order, fallback revision lookup and strict routes", async () => {
  const r = await investigate(async (op, id) => {
    if (op === "history")
      return [
        {
          sha: "b",
          commit: { tree: { sha: "b" }, message: "test" },
          parents: [{ sha: "a" }],
        },
      ];
    if (op === "commit")
      return { ...commit(id), message: "first", parents: [] };
    return fake([], [])(op, id);
  });
  assert.equal(r.base.sha, "a");
  assert.equal(r.risk, "Low");
  await assert.rejects(compare(() => {}, commit("a"), commit("a")));
  assert.throws(() =>
    gitPath({ op: "commit", repo: "owner/repo", sha: "HEAD" }),
  );
  assert.equal(
    gitPath({ op: "commit", repo: "owner/repo", sha: "a".repeat(40) }),
    "/repos/owner/repo/git/commits/" + "a".repeat(40),
  );
});
test("only approved fields reach Gemini, handles incomplete answers and quotas", async (t) => {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test";
  t.after(() => {
    if (old === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = old;
  });
  const payload = {
    rule: "nan",
    delta: "New",
    language: "TypeScript",
    consent: true,
    path: "SECRET",
  };
  let calls = 0,
    matchedCount = 1;
  const db = {
    collection: () => ({ updateOne: async () => ({ matchedCount }) }),
  };
  const invoke = async (
    body,
    status = 200,
    answer = { impact: "risk", example: "change", test: "test" },
  ) => {
    const res = {
      code: 200,
      status(c) {
        this.code = c;
        return this;
      },
      json(data) {
        return [this.code, data];
      },
    };
    return regressionFix(
      db,
      { email: "SECRET" },
      body,
      res,
      async (_, opts) => {
        calls++;
        assert.ok(!opts.body.includes("SECRET"));
        return Response.json(
          {
            candidates: [
              { content: { parts: [{ text: JSON.stringify(answer) }] } },
            ],
          },
          { status },
        );
      },
    );
  };
  assert.equal((await invoke({ ...payload, consent: false }))[0], 400);
  assert.equal((await invoke({ ...payload, rule: "constructor" }))[0], 400);
  assert.equal(calls, 0);
  assert.equal((await invoke(payload))[1].test, "test");
  const summary = {
    ...payload,
    rule: "release",
    counts: [0, 0, 0, 0, 0, 0, 1, 0],
    limited: true,
    risk: "Review",
  };
  assert.equal((await invoke(summary))[0], 200);
  assert.equal((await invoke({ ...summary, counts: ["SECRET"] }))[0], 400);
  assert.equal((await invoke(payload, 429))[0], 429);
  assert.equal((await invoke(payload, 200, {}))[0], 503);
  matchedCount = 0;
  assert.equal((await invoke(payload))[0], 429);
  assert.equal(calls, 4);
});
