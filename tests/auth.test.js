import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import app, { disconnect } from "../api/index.js";

test("MongoDB account and session lifecycle", async (t) => {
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
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  const data = {
    email: "test@example.org",
    password: "temporary-123",
    name: "Test",
  };
  let cookie = "";
  const send = (op, body = data) =>
    fetch(url + "?op=" + op, {
      method: "POST",
      headers: { cookie, "content-type": "application/json", "X-BugLens": "1" },
      body: JSON.stringify(body),
    });
  const read = async () => (await fetch(url, { headers: { cookie } })).json();
  assert.deepEqual(await read(), { accounts: true });
  assert.equal((await read()).user, undefined);
  assert.equal(
    (await send("signup", { ...data, password: "bad" })).status,
    400,
  );
  const result = await send("signup");
  assert.equal(result.status, 200);
  assert.match(result.headers.get("set-cookie"), /HttpOnly/);
  cookie = result.headers.get("set-cookie").split(";")[0];
  assert.deepEqual((await read()).user, { email: data.email, name: data.name });
  assert.equal((await send("signup")).status, 409);
  assert.equal((await send("logout")).status, 200);
  assert.deepEqual(await read(), { accounts: true });
  assert.equal((await read()).user, undefined);
  assert.equal(
    (await send("login", { ...data, password: "wrongpassword" })).status,
    401,
  );
  assert.equal((await send("login")).status, 200);
  const call = (resource, method = "GET", id = "", values = {}, version = 0) =>
    fetch(url + "?resource=" + resource + "&id=" + id, {
      method,
      headers: { cookie, "content-type": "application/json", "X-BugLens": "1" },
      body: method === "GET" ? undefined : JSON.stringify({ version, values }),
    });
  assert.equal((await call("workspace")).status, 401);
  const account = await send("login");
  cookie = account.headers.get("set-cookie").split(";")[0];
  const evidence = (op, method = "GET", body, id = "", part = 0) =>
    fetch(url + "?resource=evidence&op=" + op + "&id=" + id + "&part=" + part, {
      method,
      headers: {
        cookie,
        "X-BugLens": "1",
        "content-type": Buffer.isBuffer(body)
          ? "application/octet-stream"
          : "application/json",
      },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
  const bytes = Buffer.alloc(2097200);
  bytes.write("1a45dfa3", 0, "hex");
  const { id: attachment } = await (
    await evidence("start", "POST", { size: bytes.length, mime: "video/webm" })
  ).json();
  assert.ok(attachment);
  assert.equal(
    (await evidence("part", "PUT", Buffer.alloc(2097152), attachment)).status,
    400,
  );
  assert.equal(
    (await evidence("part", "PUT", bytes.subarray(0, 2097152), attachment))
      .status,
    200,
  );
  assert.equal(
    (await evidence("part", "GET", undefined, attachment)).status,
    400,
  );
  assert.equal(
    (await evidence("part", "PUT", bytes.subarray(2097152), attachment, 1))
      .status,
    200,
  );
  assert.equal(
    (await evidence("part", "GET", undefined, attachment)).status,
    200,
  );
  assert.equal(
    (await evidence("analyze", "POST", { consent: false }, attachment)).ok,
    false,
  );
  assert.equal(
    (await call("projects", "POST", "", { name: "Demo" })).status,
    200,
  );
  assert.equal(
    (await call("projects", "POST", "", { name: "stale" })).status,
    409,
  );
  assert.equal(
    (
      await call(
        "issues",
        "POST",
        "",
        { project: "1", title: "Regression", attachment },
        1,
      )
    ).status,
    200,
  );
  assert.equal((await call("projects", "DELETE", "1", {}, 2)).status, 400);
  const patch = await call(
    "issues",
    "PATCH",
    "2",
    { status: "Resolved", note: "Verified" },
    2,
  );
  assert.equal((await patch.json()).issues[0].notes[0].body, "Verified");
  const readPart = () => evidence("part", "GET", undefined, attachment, 1);
  assert.equal((await (await readPart()).arrayBuffer()).byteLength, 48);
  const old = cookie;
  cookie = ""; // The other user signs up in an independent browser session.
  const other = await send("signup", { ...data, email: "another@example.org" });
  cookie = other.headers.get("set-cookie").split(";")[0];
  assert.deepEqual(await (await call("issues")).json(), []);
  assert.equal((await readPart()).status, 404);
  cookie = old;
  assert.equal((await call("issues", "DELETE", "2", {}, 3)).status, 200);
  assert.equal((await readPart()).status, 404);
  assert.equal((await call("projects", "DELETE", "1", {}, 4)).status, 200);
  assert.deepEqual((await (await call("workspace")).json()).projects, []);
  // Switching users in the same browser invalidates the previous session.
  assert.equal(
    (await send("login", { ...data, email: "another@example.org" })).status,
    200,
  );
  assert.equal((await call("workspace")).status, 401);
});

test("Readiness keeps guest mode available for missing and invalid configuration", async (t) => {
  await disconnect();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  t.after(async () => {
    server.close();
    await disconnect();
    delete process.env.MONGODB_URI;
  });
  const read = async () =>
    (await fetch("http://127.0.0.1:" + server.address().port + "/api")).json();
  delete process.env.MONGODB_URI;
  assert.deepEqual(await read(), { accounts: false });
  process.env.MONGODB_URI = "invalid-scheme";
  assert.deepEqual(await read(), { accounts: false });
  assert.deepEqual(await read(), { accounts: false });
});
