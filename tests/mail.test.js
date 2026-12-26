import test from "node:test";
import assert from "node:assert/strict";
import { deliverInvite, sendInvite } from "../invitations.js";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
test("Automatic Brevo delivery uses an HTTPS join link and rejects incomplete provider responses", async () => {
  process.env.BREVO_API_KEY = "mock";
  process.env.BREVO_SENDER_EMAIL = "sender@example.invalid";
  await deliverInvite(
    "invitee@example.invalid",
    "test-code",
    async (url, req) => {
      assert.equal(url, "https://api.brevo.com/v3/smtp/email");
      assert.equal(req.method, "POST");
      const body = JSON.parse(req.body);
      assert.equal(body.to[0].email, "invitee@example.invalid");
      assert.ok(
        body.textContent.includes(
          "https://buglens-ai-sk.vercel.app/#join/test-code",
        ),
      );
      assert.equal(req.redirect, "error");
      return Response.json({ messageId: "mock" });
    },
  );
  for (const r of [new Response(null, { status: 429 }), Response.json({})])
    await assert.rejects(
      deliverInvite("test@example.invalid", "mock", async () => r),
    );
});
test("Invite failures restore existing links, rate limits apply and success responses omit codes", async (t) => {
  const mongo = await MongoMemoryServer.create({
    binary: { version: "8.3.16" },
  });
  const client = await MongoClient.connect(mongo.getUri());
  t.after(async () => {
    await client.close();
    await mongo.stop();
  });
  const store = client.db("test").collection("workspaces");
  const admin = { _id: "team-1", "team.owner": "owner" };
  await store.insertOne({
    _id: "team-1",
    team: { owner: "owner", invite: "original", until: Date.now() + 5000 },
  });
  const res = {
    status(n) {
      this.n = n;
      return this;
    },
    json(data) {
      return data;
    },
  };
  const invoke = (send) =>
    sendInvite(
      store,
      admin,
      "qa@example.invalid",
      "hash",
      "test-code",
      () => "hashed",
      res,
      send,
    );
  delete process.env.BREVO_API_KEY;
  await invoke(() => assert.fail());
  assert.equal(res.n, 503);
  process.env.BREVO_API_KEY = "mock";
  process.env.BREVO_SENDER_EMAIL = "sender@example.invalid";
  await invoke(async () => {
    throw Error("simulated failure");
  });
  assert.equal(res.n, 502);
  assert.equal((await store.findOne(admin)).team.invite, "original");
  await invoke(() => assert.fail());
  assert.equal(res.n, 429);
  await store.updateOne(admin, { $unset: { "team.sentAt": 1 } });
  assert.deepEqual(await invoke(async () => {}), { sent: true });
  assert.equal((await store.findOne(admin)).team.recipient, "hash");
});
