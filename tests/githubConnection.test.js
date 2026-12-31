import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import app, { disconnect } from "../api/index.js";
import { checkFile } from "../src/bugRules.js";
import { gitPath } from "../src/gitRoutes.js";
import { allRepos } from "../src/gitClient.js";
test("bug finder detects code issues without evaluating source", () => {
  const rules = checkFile(
    "sample.tsx",
    `const x:number=0;function run(x:number){if(x=2)return true; if(x===NaN) return false; return true; alert("dead")}
 [1].forEach(async i=>console.log(i));switch(x){case 1:break;case 1:break} const v=<div />`,
  ).map((f) => f.rule);
  assert.deepEqual(
    new Set(rules),
    new Set(["async", "condition", "nan", "dead", "case"]),
  );
  assert.equal(checkFile("ok.js", "const x='if(a=b)'; // a===NaN").length, 0);
  assert.equal(checkFile("x.jsx", "const y=<;")[0].rule, "parse");
  assert.equal(checkFile("x.json", "{x}")[0].rule, "json");
  assert.equal(checkFile("x.js", "if(a===[]){}")[0].rule, "reference");
});
test("paginated discovery deduplicates and restricts GitHub routes", async () => {
  const pages = [];
  let found;
  await allRepos(
    "",
    {},
    undefined,
    (rows) => (found = rows),
    async (q) => {
      pages.push(q.page);
      assert.match(gitPath(q), /^\/user\/repos\?/);
      return Array.from({ length: q.page === 3 ? 2 : 100 }, (_, i) => ({
        id: i + (q.page - 1) * 99,
        name: "abc",
        full_name: "qa/abc",
        private: true,
        secret: "omitted",
      }));
    },
  );
  assert.equal(found.length, 200);
  let combined;
  await allRepos(
    "",
    { connected: true, owner: "qa" },
    undefined,
    (rows) => (combined = rows),
    async (q) =>
      q.op === "installations"
        ? { installations: [{ id: 52 }] }
        : q.op === "installed"
          ? {
              repositories: [
                { id: 1, full_name: "qa/private", private: true },
                { id: 3, full_name: "org/private", private: true },
              ],
            }
          : q.op === "mine"
            ? [{ id: 1, full_name: "qa/private", private: true }]
            : [{ id: 2, full_name: "qa/public" }],
  );
  assert.deepEqual(
    combined.map((x) => x.repo),
    ["qa/private", "qa/public", "org/private"],
  );
  assert.ok(found.every((x) => x.private && !x.secret));
  assert.deepEqual(pages, [1, 2, 3]);
  assert.throws(() => gitPath({ op: "blob", repo: "foo/../bar", sha: "abc" }));
  assert.throws(() => gitPath({ op: "head", repo: "foo/.." }));
  assert.equal(
    gitPath({ op: "head", repo: "foo/.github" }),
    "/repos/foo/.github/commits?per_page=1",
  );
  assert.throws(() => gitPath({ op: "delete", repo: "a/b" }));
});
test("installation pagination preserves other results across a denied organization", async () => {
  assert.throws(() => gitPath({ op: "installed", installation: "../" }));
  let rows;
  await assert.rejects(
    allRepos(
      "",
      { connected: true },
      undefined,
      (r) => (rows = r),
      async (q) => {
        if (q.op === "mine") return [];
        if (q.op === "installations")
          return { installations: [{ id: 3 }, { id: 5 }] };
        if (q.installation === 3) throw Error("Access denied");
        assert.equal(
          gitPath(q),
          "/user/installations/5/repositories?per_page=100&page=" + q.page,
        );
        return {
          total_count: 101,
          repositories: Array.from(
            { length: q.page === 1 ? 100 : 1 },
            (_, i) => ({ id: 100 * q.page + i, private: true }),
          ),
        };
      },
    ),
    /incomplete.*Access denied/,
  );
  assert.equal(rows.length, 101);
});
test("GitHub signup, PKCE, callback binding, authenticated reads, explicit linking, unlink and password isolation", async (t) => {
  const mongo = await MongoMemoryServer.create({
    binary: { version: "8.3.16" },
  });
  process.env.MONGODB_URI = mongo.getUri();
  process.env.GITHUB_CLIENT_ID = "fixture";
  process.env.GITHUB_CLIENT_SECRET = "mock-only";
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    server.close();
    await disconnect();
    await mongo.stop();
  });
  const base = "http://127.0.0.1:" + server.address().port + "/api?";
  const transport = globalThis.fetch;
  let id = 110,
    email = "qa@example.invalid",
    verified = true;
  t.mock.method(globalThis, "fetch", async (url, req) => {
    if (url.startsWith(base)) return transport(url, req);
    if (url === "https://github.com/login/oauth/access_token") {
      assert.equal(req.body.get("code_verifier").length, 43);
      return Response.json({ access_token: "local-test-access-" + id });
    }
    const actor = Number(req.headers.Authorization.split("-").at(-1));
    assert.ok([110, 111, 112, 113].includes(actor));
    if (
      url.includes("/repos/user") &&
      (url.endsWith("/commits?per_page=1") ||
        url.endsWith("/commits?per_page=20"))
    )
      return url.includes("/repos/user" + actor + "/")
        ? Response.json([{ sha: "own" }])
        : new Response(null, { status: 404 });
    if (url.endsWith("/user"))
      return Response.json({ id, name: "GH Test", login: "mock" });
    if (url.endsWith("/user/emails"))
      return Response.json([{ primary: true, verified, email }]);
    if (url.startsWith("https://api.github.com/user/repos?"))
      return Response.json([{ name: "test", owner: actor, private: true }]);
    throw Error("Unexpected route");
  });
  let cookie = new Map();
  async function call(op, body, status = 200) {
    const r = await fetch(
      base + (op.startsWith("op=") ? op : "resource=github&op=" + op),
      {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "X-BugLens": "1",
          cookie: [...cookie].map(([k, v]) => k + "=" + v).join("; "),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "manual",
      },
    );
    assert.equal(r.status, status, op.split("&")[0]);
    for (const c of r.headers.getSetCookie()) {
      assert.ok(c.includes("HttpOnly") && !c.includes("local-test-access"));
      const [name, value] = c.split(";")[0].split("=");
      cookie.set(name, value);
    }
    return status === 302
      ? r.headers.get("location")
      : status === 200
        ? r.json()
        : null;
  }
  const start = async (link = false) => {
    const url = new URL((await call("start", { link })).url);
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.equal(url.searchParams.get("prompt"), "select_account");
    return "callback&code=example&state=" + url.searchParams.get("state");
  };
  const cb = async (path) => call(path, undefined, 302);
  await call("read", { op: "mine" }, 401);
  assert.equal(await cb((await start()) + "bad"), "/#github-error/expired");
  verified = false;
  assert.equal(await cb(await start()), "/#github-error/email");
  verified = true;
  const path = await start(),
    nonce = cookie.get("blflow");
  assert.equal(await cb(path), "/#github-connected");
  cookie.set("blflow", nonce);
  assert.equal(await cb(path), "/#github-error/expired");
  assert.equal((await call("status")).login, "mock");
  assert.equal((await call("read", { op: "mine" }))[0].name, "test");
  await call("unlink", {}, 409);
  await call("op=logout", {});
  await call("op=login", { email, password: "test-pass-123" }, 401);
  assert.equal(await cb(await start()), "/#github-connected");
  await call("op=logout", {});
  id = 111;
  email = "second@example.invalid";
  await call("op=signup", {
    name: "Original",
    email,
    password: "test-pass-123",
  });
  await call("op=logout", {});
  assert.equal(await cb(await start()), "/#github-error/existing");
  await call("op=login", { email, password: "test-pass-123" });
  assert.equal(await cb(await start(true)), "/#github-connected");
  assert.equal((await call("status")).canUnlink, true);
  const alice = cookie;
  // A separate browser signs up directly with a previously unseen GitHub identity.
  cookie = new Map();
  id = 113;
  email = "fresh@example.invalid";
  assert.equal(await cb(await start()), "/#github-connected");
  assert.equal((await call("read", { op: "mine" }))[0].owner, 113);
  await call("read", { op: "head", repo: "user111/private" }, 404);
  await call("read", { op: "history", repo: "user113/private" });
  await call("fix", { rule: "nan" }, 400);
  await call("read", { op: "head", repo: "user113/private" });
  await call("op=logout", {});
  await call("read", { op: "mine" }, 401);
  assert.equal(await cb(await start()), "/#github-connected");
  assert.equal((await call("read", { op: "mine" }))[0].owner, 113);
  cookie = alice;
  await call("read", { op: "head", repo: "user113/private" }, 404);
  await call("read", { op: "history", repo: "user113/private" }, 404);
  id = 111;
  cookie = new Map();
  await call("op=signup", {
    name: "Friend",
    email: "friend@example.invalid",
    password: "test-pass-789",
  });
  await call("read", { op: "mine" }, 401);
  // An already linked GitHub identity cannot be claimed by a second account.
  assert.equal(await cb(await start(true)), "/#github-error/linked");
  id = 112;
  assert.equal(await cb(await start(true)), "/#github-connected");
  const friend = cookie;
  const owner = async () => (await call("read", { op: "mine" }))[0].owner;
  assert.equal(await owner(), 112);
  await call("read", { op: "head", repo: "user111/private" }, 404);
  await call("read", { op: "head", repo: "user112/private" });
  cookie = new Map(friend);
  cookie.set("blgithub", alice.get("blgithub"));
  await call("read", { op: "mine" }, 401);
  assert.equal((await call("status")).login, undefined);
  cookie = alice;
  assert.equal(await owner(), 111);
  await call("read", { op: "head", repo: "user112/private" }, 404);
  await call("unlink", {});
  cookie = friend;
  assert.equal(await owner(), 112);
  cookie = alice;
  assert.equal((await call("status")).linked, false);
  await call("read", { op: "mine" }, 401);
});
