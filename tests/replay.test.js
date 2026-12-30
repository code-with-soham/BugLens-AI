import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { build } from "esbuild";
import vm from "node:vm";
import { validReplay } from "../replays.js";
import { monitor, monitorId } from "../monitor.js";
import { evidence, incidentText, localReport } from "../src/incidents.js";
import { monitorFlow } from "./monitorFlow.js";
import app, { disconnect } from "../api/index.js";

test("action payload permits only bounded, ordered time buckets, action codes and grid zones", () => {
  const token = randomUUID();
  for (const actions of [
    [],
    null,
    [[1, "button", 10]],
    [[0, "key", 1]],
    [[0, "link", 2, "private"]],
    [[2, "up", 2]],
    [
      [1, "click", 1],
      [2, "button", 2],
    ],
    [[0.5, "button", 1]],
    [[121, "click", 2]],
    Array(25).fill([1, "button", 1]),
  ])
    assert.equal(validReplay({ token, actions }), false);
  assert.equal(
    validReplay({
      token,
      actions: [
        [120, "history", 0],
        [0, "button", 3],
      ],
    }),
    true,
  );
});
test("SDK requires opt-in, bounds memory, clears when hidden or revoked, detaches listeners", async () => {
  const sdk = await build({
    entryPoints: ["sdk/browser.ts"],
    bundle: true,
    write: false,
    globalName: "BugLens",
    format: "iife",
  });
  const calls = [],
    listeners = {},
    window = {
      scrollY: 0,
      innerWidth: 100,
      innerHeight: 100,
      setInterval: () => 1,
      clearInterval: () => {},
      addEventListener: (n, f) => (listeners[n] = f),
      removeEventListener: (n) => delete listeners[n],
    };
  const document = {
    ...window,
    currentScript: {
      src: "https://site.invalid/buglens.js",
      dataset: { key: "public", replay: randomUUID() },
    },
  };
  class Element {
    tagName = "BUTTON";
    closest(selector) {
      return selector.startsWith("button") ? this : null;
    }
  }
  let now = 0;
  const ctx = {
    window,
    document,
    Element,
    URL,
    Error,
    performance: { now: () => now },
    fetch: async (url, options) => calls.push(JSON.parse(options.body)),
  };
  vm.runInNewContext(sdk.outputFiles[0].text, ctx);
  const fire = () => {
    listeners.error({ error: new TypeError("private") });
    return calls.at(-1).replay;
  };
  const click = () =>
    listeners.click({
      target: new Element(),
      isTrusted: true,
      detail: 1,
      clientX: 80,
      clientY: 90,
    });
  assert.equal(fire(), undefined);
  assert.ok(!listeners.click);
  ctx.BugLens.setReplayConsent(true);
  for (let i = 0; i < 30; i++) {
    now += 250;
    click();
  }
  assert.equal(calls.length, 1);
  const replay = fire();
  assert.equal(replay.actions.length, 24);
  assert.deepEqual(replay.actions[0], [23, "button", 9]);
  now += 30001;
  assert.equal(fire(), undefined);
  click();
  document.hidden = true;
  listeners.visibilitychange();
  document.hidden = false;
  assert.equal(fire(), undefined);
  click();
  ctx.BugLens.setReplayConsent(false);
  assert.equal(fire(), undefined);
  assert.ok(!listeners.click);
  ctx.BugLens.setReplayConsent(true);
  click();
  listeners.pagehide();
  assert.equal(fire(), undefined);
  assert.ok(!JSON.stringify(calls).includes("private"));
});
test("owner-only storage, expiry, erasure and rotation preserve monitor groups and exclude traces from reports", async (t) => {
  const mongo = await MongoMemoryServer.create({
    binary: { version: "8.3.16" },
  });
  process.env.MONGODB_URI = mongo.getUri();
  const client = await MongoClient.connect(mongo.getUri()),
    db = client.db("buglens"),
    store = db.collection("replays");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  t.after(async () => {
    server.close();
    await client.close();
    await disconnect();
    await mongo.stop();
  });
  await monitorFlow(
    "http://127.0.0.1:" + server.address().port + "/api",
    async ({ call, path, send }) => {
      const route = path + "&op=replay";
      await call(route, { enabled: "yes" }, 400);
      const actions = [
        [22, "button", 4],
        [8, "down", 0],
        [1, "link", 3],
      ];
      const replay = { token: randomUUID(), actions };
      await send({ replay });
      assert.equal(await store.countDocuments(), 0);
      const config = await call(route, { enabled: true });
      replay.token = config.replayToken;
      assert.ok(replay.token);
      await send({ replay: { ...replay, private: "no" } });
      assert.equal(await store.countDocuments(), 0);
      await send({ replay });
      const doc = await call(path),
        g = doc.groups[0];
      assert.equal(doc.groups.length, 2);
      assert.deepEqual(g.replay.actions, actions);
      assert.ok(!JSON.stringify(evidence(g, "Unknown")).includes("actions"));
      assert.ok(
        !incidentText(g.fingerprint, localReport(g)).includes("button"),
      );
      const owner = (await db.collection("users").findOne({})).email;
      const req = { query: { id: "1" }, method: "GET" };
      const view = await monitor(req, { json: (d) => d }, db, owner, false);
      assert.ok(!view.replayToken && !view.groups[0].replay);
      assert.equal(
        await monitor(
          { ...req, method: "POST" },
          { sendStatus: (s) => s },
          db,
          owner,
          false,
        ),
        403,
      );
      assert.equal((await store.findOne({})).monitor, monitorId(owner, "1"));
      await send();
      assert.deepEqual((await call(path)).groups[0].replay.actions, actions);
      await send({
        replay: { token: replay.token, actions: [[0, "click", 2]] },
      });
      assert.equal(await store.countDocuments(), 1);
      assert.equal((await call(path)).groups[0].replay.actions.length, 1);
      await store.updateMany({}, { $set: { expires: new Date(0) } });
      assert.ok(!(await call(path)).groups[0].replay);
      await send({ replay });
      await call(route, { enabled: false });
      assert.equal(await store.countDocuments(), 0);
      const next = await call(route, { enabled: true });
      assert.notEqual(next.replayToken, replay.token);
      await send({ replay });
      assert.equal(await store.countDocuments(), 0);
      await send({ replay: { ...replay, token: next.replayToken } });
    },
  );
  assert.equal(await store.countDocuments(), 0);
});
