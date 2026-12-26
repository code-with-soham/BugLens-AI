export function handoff(issue, project) {
  const r = issue.report;
  const steps = (rows) => rows.map((s, i) => i + 1 + ". " + s).join("\n");
  return [
    "BL-" + issue.id + " · " + issue.title,
    project.name + " / " + issue.status + " / " + issue.priority,
    "Generated " +
      new Date(r.at).toISOString() +
      " · " +
      r.model +
      " · AI draft, verify before acting",
    "Summary\n" + r.summary,
    "Recommended priority · " + r.priority + "\n" + r.rationale,
    "Possible root cause (unverified)\n" + r.hypothesis,
    "Reported evidence\n" + r.evidence,
    "Unknowns\n" + r.uncertainty,
    "Investigation\n" + steps(r.investigation),
    "Suggested fixes\n" + steps(r.fixes),
    "Regression tests\n" + steps(r.tests),
  ].join("\n\n");
}
export const sample = {
  id: "DEMO",
  title: "Cart stays open after checkout",
  priority: "Medium",
  status: "Open",
  report: {
    summary:
      "Checkout does not advance to payment after a customer taps the button.",
    priority: "High",
    rationale:
      "The purchase flow appears blocked. Scope and workarounds are unknown.",
    hypothesis:
      "An invalid cart state may be blocking submission without displaying a validation message.",
    evidence: "The reporter sees the cart after tapping Checkout.",
    uncertainty:
      "A failed request could look identical. No network trace was supplied.",
    investigation: [
      "Reproduce with a valid cart and watch for the checkout request.",
      "If no request starts, inspect the submit handler and validation result.",
    ],
    fixes: [
      "If validation blocks submission, surface the missing field and move focus to it.",
      "If the request fails, preserve the cart and display a retry action.",
    ],
    tests: [
      "A valid cart advances to payment exactly once.",
      "An incomplete cart displays an actionable message.",
    ],
  },
};
