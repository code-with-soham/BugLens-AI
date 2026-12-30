import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
export async function monitorFlow(url, verifyIncident) {
  let cookie = "";
  const origin = "https://example.invalid";
  async function call(
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) {
    const r = await fetch(url + "?" + path, {
      method,
      headers: { cookie, "Content-Type": "application/json", "X-BugLens": "1" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(35000),
    });
    assert.equal(r.status, status, path + " returned " + r.status);
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    if (status === 200) return path.includes("watch") ? r : r.json();
  }
  const path = "resource=monitor&id=1";
  await call(path, null, 401);
  await call("op=signup", {
    name: "Monitor QA",
    email: randomUUID() + "@example.invalid",
    password: randomUUID(),
  });
  await call("resource=projects", {
    version: 0,
    values: { name: "QA Monitor" },
  });
  try {
    await call("resource=monitor&id=2", null, 403);
    await call(path + "&op=enable", { origin: origin + "/private" }, 400);
    const { key } = await call(path + "&op=enable", { origin });
    const event = {
      key,
      category: "Property access",
      type: "TypeError",
      kind: "error",
      source: "app.js",
      line: 10,
      column: 20,
      release: "1.0",
      environment: "production",
      message: "ignored field",
    };
    async function send(fields = {}, status = 204, site = origin) {
      const r = await fetch(url + "?resource=collect", {
        method: "POST",
        headers: { origin: site },
        body: JSON.stringify({ ...event, ...fields }),
      });
      assert.equal(r.status, status, "collector returned " + r.status);
      if (status === 204)
        assert.equal(r.headers.get("access-control-allow-origin"), origin);
    }
    await send({}, 403, "https://other.invalid");
    await send({ source: "app.js?secret" }, 400);
    const watch = await call(path + "&op=watch&version=1");
    await send();
    assert.match(await watch.text(), /version":2/);
    await Promise.all(Array.from({ length: 5 }, () => send()));
    await send({ kind: "rejection" });
    let report = await call(path);
    assert.equal(report.total, 7);
    assert.deepEqual(
      report.groups.map((g) => g.hits),
      [1, 6],
    );
    assert.ok(!JSON.stringify(report).includes("ignored field"));
    assert.equal(
      report.history.reduce((n, h) => n + h.count, 0),
      7,
    );
    if (verifyIncident) await verifyIncident({ call, path, report, send });
    report = await call(path + "&op=test", {});
    assert.equal(report.groups[0].sample, true);
    const rotated = await call(path + "&op=rotate", {});
    await send({}, 403);
    await send({ key: rotated.key });
    await call(path + "&op=disable", {});
    await send({ key: rotated.key }, 403);
    assert.deepEqual(await call(path), { admin: true });
  } finally {
    await call("resource=projects&id=1", { version: 1 }, 200, "DELETE");
    await call("op=logout", {});
  }
}
