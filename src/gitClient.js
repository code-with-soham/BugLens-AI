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
  const installations = new Set();
  const connected = access.connected && !login;
  const sources = login ? [{ op: "public", login }] : [{ op: "mine" }];
  if (!login && access.owner)
    sources.push({ op: "public", login: access.owner });
  if (connected) sources.push({ op: "installations" });
  const failures = new Set();
  for (const query of sources) {
    try {
      for (let page = 1; ; page++) {
        signal?.throwIfAborted();
        const data = await read({ ...query, page }, access, signal);
        const batch =
          query.op === "installed"
            ? data.repositories
            : query.op === "installations"
              ? data.installations
              : data;
        if (!Array.isArray(batch)) throw Error("Unexpected repository list.");
        if (query.op === "installations") {
          for (const item of batch) {
            if (installations.has(item.id)) continue;
            installations.add(item.id);
            sources.push({ op: "installed", installation: item.id });
          }
        } else {
          for (const item of batch) {
            rows.set(item.id, {
              id: item.id,
              name: item.name,
              repo: item.full_name,
              private: item.private,
              language: item.language,
              branch: item.default_branch,
              archived: item.archived,
            });
          }
          progress([...rows.values()]);
        }
        if (batch.length < 100 || page * 100 >= data.total_count) break;
      }
    } catch (error) {
      if (!connected || signal?.aborted) throw error;
      failures.add(error.message);
    }
  }
  if (failures.size)
    throw Error(
      "Repository list may be incomplete. " + [...failures].join(" "),
    );
  return { installations: connected ? installations.size : undefined };
}
