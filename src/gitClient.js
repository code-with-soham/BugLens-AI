import { gitPath, gitError } from "./gitRoutes.js";
export async function provider(op, body, signal) {
  const r = await fetch("/api?resource=github&op=" + op, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-BugLens": "1" },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw Error(data?.error || gitError(r.status));
  return data;
}
export async function readGit(query, access = {}, signal) {
  const path = gitPath(query);
  if (access.connected && !access.token) return provider("read", query, signal);
  const r = await fetch("https://api.github.com" + path, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    headers: {
      Accept: "application/vnd.github+json",
      ...(access.token ? { Authorization: "Bearer " + access.token } : {}),
    },
    signal: signal || AbortSignal.timeout(20000),
  });
  if (!r.ok) throw Error(gitError(r.status));
  return r.json();
}
export async function allRepos(
  login,
  access,
  signal,
  progress,
  read = readGit,
) {
  const rows = new Map();
  const sources = !login && access.owner ? ["", access.owner] : [login];
  for (const owner of sources) {
    for (let page = 1; ; page++) {
      const batch = await read(
        { op: owner ? "public" : "mine", login: owner, page },
        access,
        signal,
      );
      if (!Array.isArray(batch)) throw Error("Unexpected repository list.");
      for (const item of batch)
        rows.set(item.id, {
          id: item.id,
          name: item.name,
          repo: item.full_name,
          private: item.private,
          language: item.language,
          branch: item.default_branch,
          archived: item.archived,
        });
      progress([...rows.values()]);
      if (batch.length < 100) break;
    }
  }
}
