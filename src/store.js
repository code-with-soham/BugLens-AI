import { headers } from "./teamApi";
import { apply, example } from "./model";
const key = "buglens-guest-v2";
export async function work(
  user,
  previous,
  resource = "workspace",
  method = "GET",
  id = "",
  values = {},
) {
  if (!user) {
    const raw = localStorage.getItem(key);
    const data = raw ? JSON.parse(raw) : example();
    if (previous && previous.version !== data.version)
      throw Error("Changes in another tab. Refresh first.");
    const updated =
      method === "GET" ? data : apply(data, resource, method, id, values);
    localStorage.setItem(key, JSON.stringify(updated));
    return updated;
  }
  const r = await fetch("/api?" + new URLSearchParams({ resource, id }), {
    method,
    headers: {
      ...headers(),
      "Content-Type": "application/json",
      "X-BugLens": "1",
    },
    body: previous
      ? JSON.stringify({ version: previous.version, values })
      : undefined,
  });
  if (r.status === 401) throw Error("Session expired. Sign in again.");
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Unable to save.");
  return result;
}
