import { createServer } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import assert from "node:assert/strict";
import { example, empty } from "../src/model.js";
test("Phase 5 pages render populated and empty states and role-specific controls", async (t) => {
  const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
  });
  t.after(() => server.close());
  const { default: Analytics } =
    await server.ssrLoadModule("/src/Analytics.jsx");
  const { default: GitHub } = await server.ssrLoadModule("/src/GitHub.jsx");
  const { Team, Inbox } = await server.ssrLoadModule("/src/Team.jsx");
  const render = (view, props) =>
    renderToStaticMarkup(createElement(view, props));
  const data = example();
  const { default: Triage } = await server.ssrLoadModule("/src/Triage.jsx");
  assert.match(render(Triage, data), /Sample developer report/);
  assert.match(
    render(Triage, { ...data, user: {} }),
    /Generate developer report/,
  );
  assert.match(render(Triage, empty()), /Create an issue/);
  const ready = structuredClone(data);
  ready.issues[0].report = {
    ...(await import("../src/handoff.js")).sample.report,
    priority: "Low",
    at: Date.now(),
    model: "mock",
  };
  const page = render(Triage, { ...ready, user: {} });
  for (const label of [
    "Apply Low priority",
    "Suggested fixes",
    "Root cause hypothesis",
    "Regression tests",
    "Download",
  ])
    assert.ok(page.includes(label));
  data.projects[0].repo = "octocat/Hello-World";
  assert.match(render(Analytics, data), /Median resolution/);
  assert.match(render(Analytics, empty()), /No active issues/);
  assert.match(render(GitHub, data), /Browse issues/);
  assert.match(render(GitHub, empty()), /owner\/repository/);
  assert.match(render(Inbox, { data, read: 0 }), /Mark all read/);
  assert.match(render(Team, {}), /Sign in to collaborate/);
  globalThis.sessionStorage = { getItem: () => "" };
  t.after(() => delete globalThis.sessionStorage);
  const { emailDraft } = await server.ssrLoadModule("/src/Sharing.jsx");
  const draft = emailDraft(
    "qa+team@example.invalid",
    "UX & Dev",
    "test-code",
    "https://example.org",
  );
  assert.equal(draft.link, "https://example.org/#join/test-code");
  assert.ok(draft.href.startsWith("mailto:qa%2Bteam@example.invalid?subject="));
  assert.ok(decodeURIComponent(draft.href).includes(draft.link));
  const team = {
    name: "QA",
    members: [{ key: "1", name: "Editor" }],
    id: "test",
    owner: "1",
    admin: true,
  };
  const props = { team, list: [team], user: { name: "Editor" } };
  assert.match(render(Team, props), /New invite/);
  assert.match(render(Team, props), /Prepare invitation/);
  assert.match(
    render(Team, { data, user: {}, list: [team] }),
    /Share a personal project/,
  );
  assert.match(render(Inbox, { data, team, read: 0 }), /Assigned to me/);
  team.admin = false;
  assert.doesNotMatch(render(Team, props), /New invite/);
  assert.match(render(Team, props), /Leave team/);
});
