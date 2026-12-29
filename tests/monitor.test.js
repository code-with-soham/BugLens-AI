import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import app, { disconnect } from "../api/index.js";
import { monitorFlow } from "./monitorFlow.js";
import { build } from "esbuild";
import vm from "node:vm";
test("monitoring access, atomic grouping, live notifications and key lifecycle", async (t) => {
  const db = await MongoMemoryServer.create({ binary: { version: "8.3.16" } });
  process.env.MONGODB_URI = db.getUri();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  t.after(async () => {
    server.close();
    await disconnect();
    await db.stop();
  });
  await monitorFlow("http://127.0.0.1:" + server.address().port + "/api");
});
test("SDK handles exceptions and rejections without transmitting raw messages, paths or credentials", async () => {
  const sdk = await build({
    entryPoints: ["sdk/browser.ts"],
    bundle: true,
    write: false,
    globalName: "BugLens",
    format: "iife",
  });
  const events = [],
    window = new EventTarget();
  const context = {
    window,
    URL,
    Error,
    document: {
      currentScript: {
        src: "https://site.invalid/buglens.js",
        dataset: { key: "test" },
      },
    },
    fetch: async (url, options) => {
      assert.equal(url, "https://site.invalid/api?resource=collect");
      events.push(options);
    },
  };
  vm.runInNewContext(sdk.outputFiles[0].text, context);
  const error = new TypeError("Cannot read properties of private");
  error.stack =
    "TypeError: private\n at f (https://app.invalid/private/site.js?private:8:10)";
  const fire = () =>
    window.dispatchEvent(
      Object.assign(new Event("error"), {
        error,
        filename: "https://app.invalid/private/main.js?private",
        lineno: 5,
        colno: 4,
      }),
    );
  fire();
  window.dispatchEvent(
    Object.assign(new Event("unhandledrejection"), { reason: error }),
  );
  assert.equal(events.length, 2);
  assert.equal(events[0].credentials, "omit");
  assert.equal(JSON.parse(events[0].body).source, "main.js");
  assert.equal(JSON.parse(events[1].body).source, "site.js");
  assert.equal(JSON.parse(events[1].body).line, 8);
  assert.ok(!JSON.stringify(events).includes("private"));
  for (let i = 0; i < 30; i++) fire();
  assert.equal(events.length, 20);
  const stop = context.BugLens.init({
    key: "new",
    endpoint: "https://site.invalid/api?resource=collect",
  });
  fire();
  stop();
  fire();
  assert.equal(events.length, 21);
});
