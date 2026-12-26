import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "../gemini.js";
import { measure } from "../src/vision.js";
test("pixel analysis identifies blank and changed samples", () => {
  const prior = new Uint8ClampedArray(32);
  const next = prior.slice();
  next.fill(255, 0, 16);
  assert.equal(measure(prior).flat, true);
  assert.deepEqual(measure(next, prior), { flat: false, change: 50 });
});
test("Gemini constructs multimodal input and validates the draft with a simulated transport", async () => {
  const data = {
    title: "Payment failed",
    priority: "High",
    observed: "Error",
    expected: "Checkout",
    steps: ["Click"],
    evidence: "00:01",
    hypothesis: "Unknown",
  };
  for (const mime of ["image/png", "video/webm"]) {
    const draft = await generate(
      { mime },
      Buffer.from("example"),
      "context",
      async (url, args) => {
        const input = JSON.parse(args.body);
        assert.equal(input.contents[0].parts[0].inlineData.mimeType, mime);
        return Response.json({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(data) }] } },
          ],
        });
      },
    );
    assert.equal(draft.priority, "High");
    assert.equal(draft.model, "gemini-3.1-flash-lite");
    if (mime === "image/png") {
      assert.doesNotMatch(draft.description, /Click/);
      assert.match(draft.description, /single screenshot/);
    } else assert.match(draft.description, /Sequence to verify/);
    assert.match(draft.description, /00:01/);
  }
  await assert.rejects(
    generate(
      { mime: "image/png" },
      Buffer.alloc(5),
      "",
      async () => new Response("", { status: 429 }),
    ),
    { quota: true },
  );
});

test("Gemini rejects truncated reports and returns safe failure metadata", async () => {
  const file = { mime: "video/webm" };
  await assert.rejects(
    generate(file, Buffer.alloc(8), "", async () =>
      Response.json({
        candidates: [
          { finishReason: "MAX_TOKENS", content: { parts: [{ text: "{}" }] } },
        ],
      }),
    ),
    /Incomplete response/,
  );
  for (const status of [400, 403, 404, 503]) {
    await assert.rejects(
      generate(
        file,
        Buffer.alloc(8),
        "",
        async () => new Response("private provider diagnostic", { status }),
      ),
      { message: "Gemini unavailable", providerStatus: status, quota: false },
    );
  }
});
