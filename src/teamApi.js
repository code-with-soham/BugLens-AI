export const space = () => sessionStorage.getItem("bl-space") || "";
export const liveProject = () =>
  space() ? sessionStorage.getItem("bl-live") || "" : "";
export const headers = () => ({
  "X-BugLens-Space": space(),
  "X-BugLens-Project": liveProject(),
});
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
export function switchSpace(id, view = "Team", pid = "") {
  if (pid) sessionStorage.setItem("bl-live", pid);
  else sessionStorage.removeItem("bl-live");
  if (id) sessionStorage.setItem("bl-space", id);
  else sessionStorage.removeItem("bl-space");
  location.hash = "app/" + view;
  location.reload();
}
