import test from "node:test";
import assert from "node:assert/strict";
import { apply, example } from "../src/model.js";
import { cosine, pairs, localMatches, overlap } from "../src/similarity.js";
import { pipeline, dimensions, model, embed, similar } from "../vectors.js";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
test("local matching separates unrelated reports and scopes duplicate groups", () => {
  const d = example();
  assert.equal(
    overlap("Payment button not responding", "Checkout button is unresponsive"),
    1,
  );
  assert.equal(
    overlap("Payment button not working", "Checkout button is unresponsive"),
    1,
  );
  const found = localMatches(d.issues, "payment button not responding");
  assert.match(d.issues.find((i) => i.id === found[0].id).title, /checkout/i);
  assert.equal(localMatches(d.issues, "mercury venus").length, 0);
  const hits = pairs(d.issues, (a, b) => overlap(a.title, b.title));
  assert.ok(hits.some((x) => x.id === "22" && x.original === "21"));
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([0, 0], [1, 1]), 0);
});
test("relationships reject cycles and cross-project links, unlink on delete", () => {
  const link = (d, id, target) =>
    apply(d, "issues", "PATCH", id, { duplicateOf: target });
  const d = link(example(), "22", "21");
  assert.throws(() => link(d, "21", "22"));
  assert.throws(() => link(d, "21", "21"));
  assert.throws(() => link(d, "22", "20"));
  assert.throws(() => apply(d, "issues", "PATCH", "21", { project: "2" }));
  assert.equal(link(d, "22", "").issues[0].duplicateOf, undefined);
  assert.equal(
    apply(d, "issues", "DELETE", "21").issues[0].duplicateOf,
    undefined,
  );
});
test("Atlas exact search restricts matches to the caller and project", () => {
  const stage = pipeline("tenant", "7", [0, 1], 3)[0].$vectorSearch;
  assert.deepEqual(stage.filter, { tenant: "tenant", project: "7" });
  assert.equal(stage.exact, true);
});
test("rejects malformed vectors and quota failures without paid retry", async () => {
  await assert.rejects(
    embed(["example"], async () =>
      Response.json({ embeddings: [{ values: [1] }] }),
    ),
    { status: 502 },
  );
  await assert.rejects(
    embed(["example"], async () => new Response("", { status: 429 })),
    { status: 429 },
  );
});
test("MongoDB caches unchanged data, scopes tenants and rejects missing consent", async (t) => {
  const server = await MongoMemoryServer.create({
    binary: { version: "8.3.16" },
  });
  const client = await MongoClient.connect(server.getUri());
  t.after(async () => {
    await client.close();
    await server.stop();
  });
  const db = client.db("vectorTests");
  let calls = 0;
  const provider = async (url, opts) => {
    const { requests } = JSON.parse(opts.body);
    assert.ok(url.endsWith(model + ":batchEmbedContents"));
    calls += requests.length;
    return Response.json({
      embeddings: requests.map((r) => {
        assert.equal(r.outputDimensionality, dimensions);
        const values = Array(dimensions).fill(0);
        values[r.content.parts[0].text.includes("payment") ? 1 : 0] = 1;
        return { values };
      }),
    });
  };
  const state = {
    projects: [{ id: "1" }],
    issues: [
      { project: "1", id: "2", title: "payment issue" },
      { project: "1", id: "3", title: "avatar" },
    ],
  };
  const params = {
    mode: "search",
    project: "1",
    query: "payment",
    consent: true,
  };
  const run = (email, options = params) =>
    similar(db, email, state, options, provider);
  await assert.rejects(run("a", { ...params, consent: false }), {
    status: 400,
  });
  assert.equal(calls, 0);
  const r = await run("a");
  assert.equal(r.engine, "cosine");
  assert.equal(r.matches[0].id, "2");
  assert.equal(calls, 3);
  assert.equal((await run("a")).indexed, 0);
  assert.equal((await run("b")).indexed, 2);
  state.issues[0].title = "revised payment issue";
  assert.equal((await run("a")).indexed, 1);
  assert.equal(await db.collection("issueVectors").countDocuments(), 4);
  assert.equal(
    (await run("b", { ...params, mode: "draft", exclude: "2" })).matches.length,
    0,
  );
});
