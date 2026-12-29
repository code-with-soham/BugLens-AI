import test from "node:test";
import assert from "node:assert/strict";
import {
  seedDemo,
  caseIds,
  candidates,
  changeDemo,
  loadDemo,
  demoKey,
} from "../src/demoData.js";
import { metrics } from "../src/metrics.js";
import { handoff } from "../src/handoff.js";
test("Demo has three case reports, one local checkout duplicate and a reversible link", () => {
  let d = seedDemo();
  assert.equal(d.projects.length, 3);
  assert.equal(d.issues.length, 19);
  for (const id of caseIds) {
    const item = d.issues.find((i) => i.id === id);
    const report = handoff(
      item,
      d.projects.find((p) => p.id === item.project),
    );
    assert.match(report, /Illustrative AI report/);
    assert.ok(report.includes(item.report.fixes[0]));
  }
  const [hit] = candidates(
    d,
    d.issues.find((i) => i.id === "21"),
  );
  assert.equal(hit.id, "22");
  d = changeDemo(d, "21", { duplicateOf: hit.id });
  assert.equal(d.issues.find((i) => i.id === "21").duplicateOf, "22");
  d = changeDemo(d, "21", { duplicateOf: "" });
  assert.ok(!d.issues.find((i) => i.id === "21").duplicateOf);
});
test("Demo edits update metrics and history while a fresh seed resets all changes", () => {
  const d = seedDemo(),
    before = metrics(d.issues, 14);
  const next = changeDemo(d, "21", {
    priority: "High",
    assignee: "Sam Lee",
    status: "Resolved",
    note: "Checked",
  });
  const item = next.issues.find((i) => i.id === "21");
  assert.equal(item.assignee, "Sam Lee");
  assert.equal(item.priority, "High");
  assert.equal(item.notes[0].body, "Checked");
  assert.equal(next.activity[0].actor, "Demo visitor");
  assert.equal(metrics(next.issues, 14).resolved, before.resolved + 1);
  assert.equal(metrics(next.issues, 14).active, before.active - 1);
  assert.equal(seedDemo().issues.find((i) => i.id === "21").status, "Open");
  assert.throws(() => changeDemo(d, "21", { assignee: "Outsider" }));
});
test("Demo reads only its own session key and handles unavailable storage", () => {
  const d = changeDemo(seedDemo(), "21", { note: "Restore me" });
  try {
    globalThis.sessionStorage = {
      getItem(key) {
        assert.equal(key, demoKey);
        return JSON.stringify(d);
      },
    };
    assert.equal(
      loadDemo().issues.find((i) => i.id === "21").notes[0].body,
      "Restore me",
    );
    globalThis.sessionStorage = {
      getItem() {
        throw Error("disabled");
      },
    };
    assert.equal(loadDemo().issues.length, 19);
  } finally {
    delete globalThis.sessionStorage;
  }
});
