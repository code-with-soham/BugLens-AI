import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
export async function collaboration(origin) {
  async function client(name) {
    let cookie = "";
    async function call(
      path,
      body,
      space = "",
      status = 200,
      method = body ? "POST" : "GET",
    ) {
      const r = await fetch(origin + "?" + path, {
        method,
        signal: AbortSignal.timeout(35000),
        headers: {
          cookie,
          "content-type": "application/json",
          "X-BugLens": "1",
          "X-BugLens-Space": space,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(
        r.status,
        status,
        path + " returned " + r.status + " expected " + status,
      );
      if (status !== 200) return;
      if (r.headers.has("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      if (path.includes("resource=stream")) return r;
      return r.json();
    }
    call.email = "qa-" + randomUUID() + "@example.invalid";
    await call("op=signup", {
      name,
      email: call.email,
      password: randomUUID() + randomUUID(),
    });
    return call;
  }
  const a = await client("QA Owner"),
    b = await client("QA Editor");
  const teams = "resource=teams&op=",
    workspace = "resource=workspace";
  const { id } = await a(teams + "create", { name: "QA shared space" });
  const mutation = (
    client,
    type,
    version,
    values = {},
    method = "POST",
    key = "",
    status = 200,
  ) =>
    client(
      "resource=" + type + "&id=" + key,
      { version, values },
      id,
      status,
      method,
    );
  try {
    await b(workspace, null, id, 403);
    const old = await a(teams + "invite", { id });
    await a(teams + "revoke", { id });
    await b(teams + "join", old, "", 400);
    const wrong = await a(teams + "invite", {
      id,
      email: "another@example.invalid",
    });
    await b(teams + "join", wrong, "", 400);
    const invite = await a(teams + "invite", { id, email: b.email });
    assert.equal((await b(teams + "join", invite)).id, id);
    await b(teams + "join", invite, "", 400);
    await b(teams + "invite", { id }, "", 403);
    assert.equal((await b(teams))[0].admin, false);
    await mutation(b, "projects", 1, { name: "Denied" }, "POST", "", 403);
    await mutation(a, "projects", 1, {
      name: "Test project",
      repo: "octocat/Hello-World",
    });
    const me = (await a(teams))[0].me;
    await mutation(
      b,
      "issues",
      2,
      { title: "Bad", project: "1", assigneeId: "fake" },
      "POST",
      "",
      400,
    );
    const events = a("resource=stream&version=2", null, id)
      .then((r) => r.text())
      .catch(() => null);
    await new Promise((done) => setTimeout(done, 1100));
    const values = {
      title: "Synthetic QA",
      assigneeId: me,
      project: "1",
      github: { number: 42, repo: "octocat/Hello-World", remoteState: "open" },
    };
    const issue = await mutation(b, "issues", 2, values);
    assert.equal(issue.activity[0].recipient, me);
    assert.equal(issue.issues[0].assignee, "QA Owner");
    assert.equal(issue.activity[0].actor, "QA Editor");
    assert.match(await events, /data: .*"version":3/);
    await mutation(a, "issues", 2, values, "POST", "", 409);
    await mutation(a, "issues", 3, values, "POST", "", 400);
    const update = await mutation(
      b,
      "issues",
      3,
      { note: "Checking", status: "In progress" },
      "PATCH",
      "2",
    );
    assert.equal(update.issues[0].notes[0].actor, "QA Editor");
    assert.equal((await a(workspace)).issues.length, 0);
    await mutation(b, "issues", 4, {}, "DELETE", "2", 403);
    const team = (await a(teams))[0];
    await mutation(
      a,
      "issues",
      4,
      { assigneeId: (await b(teams))[0].me },
      "PATCH",
      "2",
    );
    await a(teams + "remove", {
      id,
      target: team.members.find((x) => x.name === "QA Editor").key,
    });
    await b(workspace, null, id, 403);
    await b(teams + "join", invite, "", 400);
    assert.equal((await a(workspace, null, id)).issues[0].assignee, "");
    await b(teams + "join", await a(teams + "invite", { id }));
    await b(teams + "share", { id, project: "1", version: 0 }, "", 403);
    const own = (type, version, values) =>
      a("resource=" + type, { version, values });
    await own("projects", 0, { name: "Private QA" });
    await own("issues", 1, {
      title: "Original",
      project: "1",
      assignee: "Personal",
    });
    await own("issues", 2, { title: "Repeat", project: "1", duplicateOf: "2" });
    await a(teams + "share", { id, project: "1", version: 1 }, "", 409);
    const shared = await a(teams + "share", { id, project: "1", version: 3 });
    assert.equal(shared.count, 2);
    const copies = (await b(workspace, null, id)).issues.filter(
      (i) => i.project === shared.project,
    );
    assert.equal(copies[0].duplicateOf, copies[1].id);
    assert.equal(copies[1].assignee, "");
    assert.equal((await a(workspace)).issues[1].assignee, "Personal");
    await a(teams + "share", { id, project: "1", version: 3 }, "", 400);
    await b(teams + "leave", { id });
    await b(workspace, null, id, 403);
  } finally {
    const current = await a(workspace, null, id);
    let v = current.version;
    for (const i of current.issues)
      await mutation(a, "issues", v++, {}, "DELETE", i.id);
    for (const p of current.projects)
      await mutation(a, "projects", v++, {}, "DELETE", p.id);
    if ((await b(teams)).some((t) => t.id === id))
      await b(teams + "leave", { id });
    await a(teams + "delete", { id });
    const personal = await a(workspace);
    let ver = personal.version;
    for (const type of ["issues", "projects"])
      for (const i of personal[type])
        await a(
          "resource=" + type + "&id=" + i.id,
          { version: ver++, values: {} },
          "",
          200,
          "DELETE",
        );
    await a("op=logout", {});
    await b("op=logout", {});
  }
}
