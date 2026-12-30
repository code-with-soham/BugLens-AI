export const impacts = [
  "Unknown",
  "Cosmetic only",
  "Partial failure",
  "Core workflow blocked",
  "Widespread outage or data loss",
];
export function evidence(g, impact) {
  const {
    type,
    category,
    kind,
    source,
    line,
    column,
    environment,
    release,
    hits,
    first,
    last,
  } = g;
  return {
    type,
    category,
    kind,
    source,
    line,
    column,
    environment,
    release,
    hits,
    first,
    last,
    impact,
    sample: !!g.sample,
  };
}
const guides = {
  "Property access": [
    "A value may be missing when a property is read.",
    "Pause at the reported position and inspect the receiver before the read.",
    "Handle the missing state explicitly before rendering.",
    "if (order == null) return showUnavailable()\nreturn renderOrder(order)",
    "Try missing, delayed and valid data. Confirm the fallback clears when data arrives.",
  ],
  "Network failure": [
    "A request may have failed before a usable response arrived.",
    "Check the browser Network panel for blocked requests, offline mode and response status.",
    "Handle failed requests and unexpected response statuses with a visible recovery state.",
    "try {\n  const result = await fetch(url)\n  if (!result.ok) return showFailure()\n  return await result.json()\n} catch {\n  return showFailure()\n}",
    "Simulate offline and HTTP 500 responses. Check that the user sees a recovery action.",
  ],
  "Undefined variable": [
    "An identifier may be outside its scope or its module may have loaded too late.",
    "Check imports and script loading order at the reported location.",
    "Import the dependency explicitly before using it.",
    "import { render } from './view.js'\nrender(data)",
    "Test a cold load and direct navigation with an empty cache.",
  ],
  "Invalid call": [
    "An optional callback may be missing or have the wrong type.",
    "Inspect the value and type of the call target.",
    "Validate the callback contract before invoking it.",
    "if (typeof onSave !== 'function') return showFailure()\nonSave(value)",
    "Test omitted and valid callbacks. Verify the valid callback runs exactly once.",
  ],
  "Stack overflow": [
    "A recursive path may lack a termination condition.",
    "Look for repeating frames and cycles in the input.",
    "Track visited nodes when traversing cyclic data.",
    "if (visited.has(node)) return\nvisited.add(node)",
    "Exercise cyclic and deeply nested data and confirm traversal terminates.",
  ],
  "Parsing failure": [
    "The input may not match the expected format.",
    "Check the format and content type before parsing. Confirm whether the browser was loading a script.",
    "If JSON parsing is responsible, handle malformed data explicitly.",
    "try {\n  return JSON.parse(text)\n} catch {\n  return showInvalidData()\n}",
    "Test malformed and valid input and verify the correct state for each.",
  ],
  Exception: [
    "The category does not identify a specific cause.",
    "Reproduce on the same build and inspect the first failing frame with source maps.",
    "Once the failing operation is identified, handle its failure at the caller.",
    "try {\n  await operation()\n} catch (error) {\n  showRecoveryState()\n}",
    "Force a failure and verify recovery, then verify a successful operation.",
  ],
};
export function localReport(g, impact = impacts[0]) {
  const [hypothesis, check, fix, code, test] =
    guides[g.category] || guides.Exception;
  const repeated = g.hits >= 5 && g.environment === "production";
  const severity =
    impact === impacts[0]
      ? repeated
        ? "Medium"
        : "Low"
      : ["Low", "Low", "Medium", "High", "Critical"][impacts.indexOf(impact)];
  return {
    snapshot: evidence(g, impact),
    model: "Local rules",
    severity,
    summary: g.type + " · " + g.category + " in " + g.environment,
    rationale:
      impact === impacts[0]
        ? (repeated
            ? "Repeated production events warrant investigation."
            : "Limited frequency or non-production evidence.") +
          " User impact is unknown."
        : "Based on the selected impact of “" + impact + "”.",
    hypothesis,
    check,
    fix,
    code,
    test,
  };
}
export function incidentText(fingerprint, r) {
  const s = r.snapshot;
  return [
    "BugLens AI · Incident report" + (s.sample ? " (sample)" : ""),
    "Fingerprint #" + fingerprint,
    r.model + (r.at ? " · " + new Date(r.at).toISOString() : ""),
    s.type + " · " + s.category + " · " + s.kind,
    s.source +
      ":" +
      s.line +
      ":" +
      s.column +
      " · " +
      s.environment +
      " · " +
      s.release,
    s.hits +
      " events · " +
      new Date(s.first).toISOString() +
      " to " +
      new Date(s.last).toISOString(),
    "Reported impact · " + s.impact,
    "Severity · " + r.severity + "\n" + r.rationale,
    r.summary,
    "Possible root cause (unverified)\n" + r.hypothesis,
    "How to verify\n" + r.check,
    "Suggested change\n" + r.fix,
    "Illustrative JavaScript · review before use\n" + r.code,
    "Regression test\n" + r.test,
  ].join("\n\n");
}
