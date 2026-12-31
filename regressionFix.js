import { structured } from "./gemini.js";
import { reserveReport } from "./triage.js";
const rules = {
  nan: "equality or inequality with NaN",
  async: "async callback passed to forEach",
  dead: "statement after a control transfer",
  condition: "assignment inside a conditional",
  parse: "parser failure, possibly missing syntax plugin",
  json: "strict JSON parse failure",
  reference: "strict comparison with a fresh object or array",
  case: "duplicate switch case",
  ci: "failed CI check without logs",
};
export async function regressionFix(db, user, body, res, transport = fetch) {
  const { rule, language, consent, delta } = body || {};
  let prompt;
  if (consent !== true)
    return res.status(400).json({ error: "Confirm AI assistance." });
  if (rule === "release") {
    const { counts, risk, limited } = body;
    if (
      !Array.isArray(counts) ||
      counts.length !== 8 ||
      counts.some((x) => !Number.isSafeInteger(x) || x < 0 || x > 50000) ||
      !["Low", "High", "Review"].includes(risk) ||
      typeof limited !== "boolean"
    )
      return res.status(400).json({ error: "Invalid release signals." });
    prompt =
      "Assess a static release comparison. Heuristic rating " +
      risk +
      ". Coverage limited or files removed: " +
      limited +
      ". Counts in order (new high code, new medium code, existing signals, cleared signals, uncertain signals, candidate CI passed, failed, other): " +
      counts.join(", ") +
      ". Explain release impact with uncertainty, use example for a prioritized action plan and test for a verification checklist. No source or logs available. Never certify safety or invent code details. Plain text under 600 characters per field.";
  } else if (
    typeof rule !== "string" ||
    !Object.hasOwn(rules, rule) ||
    !["JavaScript", "TypeScript", "JSON", "CI"].includes(language) ||
    !["New", "Existing", "Uncertain"].includes(delta)
  )
    return res
      .status(400)
      .json({ error: "Choose a finding and confirm AI assistance." });
  if (!process.env.GEMINI_API_KEY?.trim())
    return res
      .status(503)
      .json({ error: "Gemini unavailable. Use the local guidance below." });
  try {
    await reserveReport(db, user, (status, message) => {
      throw Object.assign(Error(message), { limit: status === 429 });
    });
    const str = { type: "STRING" };
    const result = await structured(
      [
        {
          text:
            prompt ||
            "You are a release engineer. " +
              delta +
              " signal in " +
              language +
              " — " +
              rules[rule] +
              ". You cannot see source or logs. Explain the likely impact with uncertainty, give an illustrative minimal before/after fix (or diagnostic steps for CI or parser issues), and a concrete regression test with expected result. No markdown. Keep each field under 600 characters.",
        },
      ],
      { impact: str, example: str, test: str },
      transport,
    );
    const advice = {};
    for (const k of ["impact", "example", "test"]) {
      if (
        typeof result[k] !== "string" ||
        !result[k].trim() ||
        result[k].length > 1800
      )
        throw Error();
      advice[k] = result[k].trim();
    }
    return res.json(advice);
  } catch (e) {
    return res.status(e.limit || e.quota ? 429 : 503).json({
      error: e.limit
        ? "Daily AI limit reached. Try again tomorrow."
        : e.quota
          ? "Gemini quota reached. Try later."
          : "Gemini could not complete this suggestion. Retry later.",
    });
  }
}
