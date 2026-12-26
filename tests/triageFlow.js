import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { handoff } from "../src/handoff.js";
export async function triageFlow(origin) {
  let cookie = "",
    version = 0;
  async function send(path, method = "GET", body, status = 200) {
    const r = await fetch(origin + "?" + path, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(60000),
      headers: { cookie, "Content-Type": "application/json", "X-BugLens": "1" },
      body: body && JSON.stringify(body),
    });
    if (r.status !== status)
      throw Error(path + " returned " + r.status + " expected " + status);
    if (status !== 200) return;
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    const data = await r.json();
    if (data.version !== undefined) version = data.version;
    return data;
  }
  const change = (resource, id, values, method = "POST", status = 200) =>
    send(
      "resource=" + resource + "&id=" + id,
      method,
      { values, version },
      status,
    );
  await change("triage", "2", {}, "POST", 401);
  await send("op=signup", "POST", {
    name: "QA Triage",
    email: "triage-" + randomUUID() + "@example.invalid",
    password: randomUUID() + randomUUID(),
  });
  try {
    await change("projects", "", { name: "Synthetic QA" });
    const state = await change("issues", "", {
      title: "Order confirmation fails on double click",
      project: "1",
      description:
        "In a staging checkout, clicking Place order twice sends two identical requests. The first returns 201, the second 409. The confirmation screen shows an error even though one order exists. Single click works.",
      priority: "Low",
      note: "Private comment for test",
      report: { priority: "Critical" },
    });
    assert.ok(!state.issues[0].report);
    await change("triage", "2", {}, "POST", 400);
    await change("triage", "99", { consent: true }, "POST", 404);
    await send("resource=triage&id=2", "GET", null, 405);
    await send(
      "resource=triage&id=2",
      "POST",
      { version: 0, values: { consent: true } },
      409,
    );
    const result = await change("triage", "2", { consent: true });
    const issue = result.issues[0],
      r = issue.report;
    assert.equal(issue.priority, "Low");
    assert.ok(["Critical", "High", "Medium", "Low"].includes(r.priority));
    for (const key of [
      "summary",
      "hypothesis",
      "rationale",
      "evidence",
      "uncertainty",
      "investigation",
      "fixes",
      "tests",
    ])
      assert.ok(r[key]?.length);
    const text = handoff(issue, result.projects[0]);
    assert.ok(
      text.includes(r.fixes[0]) &&
        text.includes(r.tests[0]) &&
        text.includes(r.hypothesis),
    );
    assert.ok(!text.includes("Private comment for test"));
    assert.equal(
      (await change("triage", "2", { consent: true })).version,
      result.version,
    );
    const edited = await change(
      "issues",
      "2",
      { priority: r.priority },
      "PATCH",
    );
    assert.equal(edited.issues[0].priority, r.priority);
    assert.equal(edited.issues[0].report.at, r.at);
    assert.ok(
      !(await change("issues", "2", { description: "Updated" }, "PATCH"))
        .issues[0].report,
    );
    return {
      priority: r.priority,
      model: r.model,
      checks: r.investigation.length,
      fixes: r.fixes.length,
      tests: r.tests.length,
    };
  } finally {
    const saved = await send("resource=workspace");
    for (const i of saved.issues) await change("issues", i.id, {}, "DELETE");
    for (const p of saved.projects)
      await change("projects", p.id, {}, "DELETE");
    await send("op=logout", "POST", {});
  }
}
