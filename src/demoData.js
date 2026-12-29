import { example, apply } from "./model.js";
import { sample } from "./handoff.js";
import { localMatches } from "./similarity.js";

export const caseIds = ["21", "18", "20"];
export const people = ["Maya Chen", "Sam Lee", "Aria Patel"];
export const demoKey = "buglens-interview-v1";
export function seedDemo() {
  const data = example();
  const scenarios = [
    [
      sample.report,
      "Add the Aurora Pack to the cart. Click Checkout. The order summary remains visible instead of navigating to payment.",
    ],
    [
      {
        priority: "High",
        summary:
          "A returning user sees a blank screen after signing in on mobile.",
        evidence:
          "The login form disappears. The dashboard never becomes visible in the recorded interval.",
        hypothesis:
          "The dashboard may be waiting for a profile request that never completes.",
        uncertainty:
          "A rendering exception could produce the same symptom. There is no device log.",
        rationale:
          "The affected user cannot reach the dashboard. The extent of the failure is unknown.",
        investigation: [
          "Compare a clean sign-in with a returning session.",
          "Capture the profile response and the first render error.",
        ],
        fixes: [
          "If profile loading stalls, add a bounded wait and a visible retry state.",
        ],
        tests: [
          "A slow profile request shows a loading state and eventually offers a retry.",
          "A successful login displays the profile once.",
        ],
      },
      "On a returning mobile session, sign in and wait ten seconds. A blank screen replaces the login form. The dashboard should appear.",
    ],
    [
      {
        priority: "High",
        summary: "A payment request times out after the order is submitted.",
        evidence:
          "The example trace ends with a timeout after 30 seconds. The final order state is unknown.",
        hypothesis:
          "A downstream confirmation may arrive after the client timeout.",
        uncertainty:
          "A client timeout does not establish that the payment failed.",
        rationale:
          "Customers cannot confirm the order and may attempt to pay again.",
        investigation: [
          "Correlate the order ID with the gateway response before permitting another charge.",
        ],
        fixes: [
          "If confirmation is delayed, display a pending state and reconcile the existing order.",
        ],
        tests: [
          "Late success updates the pending order without creating another payment.",
          "A confirmed failure provides a safe retry.",
        ],
      },
      "Submit an order over a slow connection. After 30 seconds a timeout appears. The customer needs a clear payment status before trying again.",
    ],
  ];
  caseIds.forEach((id, k) => {
    const row = data.issues.find((i) => i.id === id);
    row.report = {
      ...scenarios[k][0],
      at: Date.now(),
      model: "Illustrative AI report · no live request",
    };
    row.description = scenarios[k][1];
    row.priority = "Medium";
    row.status = "Open";
    row.closed = null;
    row.assignee = "";
  });
  data.issues.find((i) => i.id === "22").title =
    "Checkout button is unresponsive on cart page";
  return data;
}
export function candidates(data, item) {
  const others = data.issues.filter(
    (i) => i.project === item.project && i.id !== item.id && !i.duplicateOf,
  );
  return localMatches(others, item.title).map((m) => ({
    ...m,
    item: others.find((i) => i.id === m.id),
  }));
}
export function changeDemo(data, id, values) {
  if (!data.issues.some((i) => i.id === id)) throw Error("Select an issue.");
  const patch = Object.fromEntries(
    Object.entries(values).filter(([k]) =>
      ["status", "priority", "note", "duplicateOf", "assignee"].includes(k),
    ),
  );
  if (patch.assignee && !people.includes(patch.assignee))
    throw Error("Select a demo member.");
  return apply(data, "issues", "PATCH", id, patch, Date.now(), "Demo visitor");
}
export function loadDemo() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(demoKey));
    if (
      saved?.projects?.length === 3 &&
      saved.issues?.length === 19 &&
      caseIds.every((id) => saved.issues.find((i) => i.id === id)?.report)
    )
      return saved;
  } catch {}
  return seedDemo();
}
