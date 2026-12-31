import { eligible, decode } from "./sourceFile.js";
import { checkFile } from "./bugRules.js";
import { readGit } from "./gitClient.js";
let context;
onmessage = async ({ data }) => {
  try {
    if (data.repo) {
      const { repo, access } = data;
      const read = (op, sha) =>
        readGit({ op, repo, sha }, access, AbortSignal.timeout(20000));
      const [head] = await read("head");
      if (!head?.sha) throw Error("No commits found.");
      const sha = head.sha;
      const [tree, checks, status] = await Promise.all([
        read("tree", head.commit.tree.sha),
        read("checks", sha).catch(() => null),
        read("status", sha).catch(() => null),
      ]);
      const files = tree.tree.filter(eligible);
      const runs = [
        ...(checks?.check_runs || []).map((c) => ({
          name: c.name,
          state: c.conclusion || c.status,
        })),
        ...(status?.statuses || []).map((c) => ({
          name: c.context,
          state: c.state,
        })),
      ];
      context = { read, files, index: 0, skipped: 0, scanned: 0 };
      postMessage({
        type: "head",
        sha,
        total: files.length,
        other: tree.tree.filter((x) => x.type === "blob").length - files.length,
        truncated: tree.truncated,
        runs,
        partial:
          !checks ||
          !status ||
          checks.total_count > 100 ||
          status.total_count > 100,
      });
    }
    const c = context,
      stop = Math.min(c.index + 12, c.files.length);
    async function next() {
      while (c.index < stop) {
        const file = c.files[c.index++];
        let findings = [];
        try {
          const blob = await c.read("blob", file.sha);
          const source = decode(blob);
          findings = checkFile(file.path, source);
          c.scanned++;
        } catch {
          c.skipped++;
        }
        postMessage({
          type: "progress",
          findings,
          scanned: c.scanned,
          skipped: c.skipped,
        });
      }
    }
    await Promise.all([next(), next(), next()]);
    postMessage({ type: "done", more: c.index < c.files.length });
  } catch (e) {
    postMessage({
      type: "error",
      error: e.message || "Could not check this repository.",
    });
  }
};
