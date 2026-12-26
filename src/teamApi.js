export const space = () => sessionStorage.getItem("bl-space") || "";
export const headers = () => ({ "X-BugLens-Space": space() });
export async function teamApi(op = "", body) {
  const r = await fetch("/api?resource=teams&op=" + op, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-BugLens": "1" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) throw Error("Sign in again.");
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Could not update team.");
  return data;
}
export function switchSpace(id, view = "Team") {
  if (id) sessionStorage.setItem("bl-space", id);
  else sessionStorage.removeItem("bl-space");
  location.hash = "app/" + view;
  location.reload();
}
