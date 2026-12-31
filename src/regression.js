import { checkFile } from "./bugRules.js";
import { eligible, decode } from "./sourceFile.js";

export function delta(before, after) {
  const rows = [],
    old = checkFile("file" + before.ext, before.text, true),
    next = checkFile("file" + after.ext, after.text, true);
  const partial = [old, next].some(
    (a) => a.length >= 30 || a.some((f) => f.rule === "parse"),
  );
  for (const { signature, ...f } of next) {
    const i = old.findIndex(
      (x) => x.rule === f.rule && x.signature === signature,
    );
    if (i >= 0) old.splice(i, 1);
    rows.push({
      ...f,
      path: after.path,
      state:
        i >= 0
          ? "Existing"
          : partial && f.rule !== "parse"
            ? "Uncertain"
            : "New",
    });
  }
  if (!partial)
    for (const { signature, ...f } of old)
      rows.push({ ...f, path: before.path, state: "Cleared" });
  return { rows, partial };
}
function runs(checks, status) {
  const byName = new Map();
  const put = (key, name, state) => {
    const value = [
      "failure",
      "error",
      "timed_out",
      "action_required",
      "startup_failure",
    ].includes(state)
      ? "fail"
      : state === "success"
        ? "pass"
        : "other";
    if (byName.get(key)?.value !== "fail") byName.set(key, { name, value });
  };
  for (const c of checks?.check_runs || [])
    put("run/" + c.app?.id + "/" + c.name, c.name, c.conclusion);
  for (const c of status?.statuses || [])
    put("status/" + c.context, c.context, c.state);
  return {
    byName,
    partial:
      !checks ||
      !status ||
      checks.total_count > 100 ||
      status.total_count > 100,
  };
}
export async function compare(read, base, head, progress = () => {}) {
  if (base.sha === head.sha) throw Error("Choose two different commits.");
  async function snapshot(c) {
    const [tree, checks, status] = await Promise.all([
      read("tree", c.tree.sha),
      read("checks", c.sha).catch(() => null),
      read("status", c.sha).catch(() => null),
    ]);
    const files = new Map(
      tree.tree.filter((f) => f.type === "blob").map((f) => [f.path, f]),
    );
    return { files, ci: runs(checks, status), truncated: tree.truncated };
  }
  const [a, b] = await Promise.all([snapshot(base), snapshot(head)]);
  const rows = [],
    notes = [],
    jobs = [],
    moved = new Map();
  let removed = 0,
    renamed = 0,
    skipped = 0,
    scanned = 0,
    incomplete = 0;
  if (a.truncated || b.truncated)
    notes.push("Truncated tree. Only common paths compared.");
  for (const [path, file] of a.files)
    if (!b.files.has(path) && !b.truncated) {
      removed++;
      if (eligible(file)) moved.set(file.sha, (moved.get(file.sha) || 0) + 1);
    }
  for (const [path, file] of b.files) {
    const old = a.files.get(path);
    if (old?.sha === file.sha) continue;
    if (!old && a.truncated) continue;
    if (!eligible(file) || (old && !eligible(old))) {
      skipped++;
      continue;
    }
    if (!old && moved.get(file.sha)) {
      renamed++;
      removed--;
      moved.set(file.sha, moved.get(file.sha) - 1);
      continue;
    }
    jobs.push({ old, file });
  }
  const readFile = async (f) => ({
    path: f.path,
    ext: f.path.slice(f.path.lastIndexOf(".")),
    text: decode(await read("blob", f.sha)),
  });
  const queue = jobs.slice(0, 16);
  async function scan() {
    while (queue.length) {
      const { old, file } = queue.shift();
      try {
        const after = await readFile(file);
        const result = delta(
          old ? await readFile(old) : { ...after, text: "" },
          after,
        );
        rows.push(...result.rows);
        if (result.partial) incomplete++;
        scanned++;
      } catch {
        incomplete++;
      }
      progress(scanned, Math.min(16, jobs.length));
    }
  }
  await Promise.all([scan(), scan()]);
  if (jobs.length > 16) notes.push("First 16 eligible changes only.");
  if (incomplete)
    notes.push(
      incomplete + " file(s) unreadable, unparsed or at the finding limit.",
    );
  if (skipped)
    notes.push(
      skipped + " unsupported, generated or oversized change(s) excluded.",
    );
  const ci = { pass: 0, fail: 0, other: 0 };
  if (a.ci.partial || b.ci.partial) notes.push("Some CI results unavailable.");
  for (const [key, { name, value }] of b.ci.byName) {
    ci[value]++;
    const prev = a.ci.byName.get(key)?.value;
    if (value === "fail" || (value === "pass" && prev === "fail"))
      rows.push({
        rule: "ci",
        title: name,
        priority: "High",
        fix: "Inspect the first failed job and rerun the same command on both commits.",
        state:
          value === "pass"
            ? "Cleared"
            : prev === "fail"
              ? "Existing"
              : prev === "pass"
                ? "New"
                : "Uncertain",
      });
  }
  if (!b.ci.byName.size) notes.push("No candidate CI results.");
  if (ci.other) notes.push("Some checks pending, skipped or inconclusive.");
  if ([...a.ci.byName.keys()].some((k) => !b.ci.byName.has(k)))
    notes.push("A baseline check is absent.");
  const order = ["New", "Uncertain", "Existing", "Cleared"];
  rows.sort(
    (x, y) =>
      order.indexOf(x.state) - order.indexOf(y.state) ||
      x.priority.localeCompare(y.priority) ||
      x.title.localeCompare(y.title),
  );
  const added = rows.filter((f) => f.state === "New");
  const score = Math.min(
    100,
    added.reduce(
      (n, f) => n + (f.rule === "ci" ? 50 : f.priority === "High" ? 35 : 15),
      0,
    ) +
      rows.filter(
        (f) => f.rule === "ci" && ["Existing", "Uncertain"].includes(f.state),
      ).length *
        30,
  );
  const risk =
    score >= 50 ? "High" : score || notes.length || removed ? "Review" : "Low";
  return {
    base,
    head,
    rows,
    ci,
    notes,
    removed,
    renamed,
    scanned,
    total: jobs.length,
    score,
    risk,
  };
}

export async function investigate(read, from, to, progress) {
  const history = (await read("history")).map((c) => ({
    sha: c.sha,
    tree: c.commit.tree,
    subject: c.commit.message.split("\n")[0].slice(0, 85),
    parent: c.parents[0]?.sha,
  }));
  async function resolve(sha) {
    const known = history.find((c) => c.sha === sha);
    if (known) return known;
    const c = await read("commit", sha);
    return {
      sha: c.sha,
      tree: c.tree,
      subject: c.message.split("\n")[0].slice(0, 85),
      parent: c.parents[0]?.sha,
    };
  }
  const head = to ? await resolve(to) : history[0];
  if (!head || (!from && !head.parent))
    throw Error(
      "Comparison requires a candidate with a parent or an explicit baseline.",
    );
  const base = await resolve(from || head.parent);
  return { ...(await compare(read, base, head, progress)), history };
}
export async function example() {
  const base = {
      sha: "b3d271a",
      subject: "Validate checkout totals",
      tree: { sha: "old" },
    },
    head = {
      sha: "f84a20c",
      subject: "Batch checkout updates",
      tree: { sha: "next" },
    };
  const files = {
    old: ["if (a = b) save();", "if (cart === []) clearCart();"],
    next: [
      "if (total === NaN) reject();\nif (a = b) save();",
      "orders.forEach(async o => save(o));",
    ],
  };
  return compare(
    async (op, id) => {
      if (op === "tree")
        return {
          tree: ["checkout.ts", "orders.ts"].map((path, i) => ({
            path: "src/" + path,
            size: 100,
            sha: id + i,
            type: "blob",
          })),
        };
      if (op === "blob")
        return {
          encoding: "base64",
          content: btoa(files[id.slice(0, -1)][id.at(-1)]),
        };
      if (op === "checks")
        return {
          check_runs: [
            {
              name: "Checkout tests",
              conclusion: id === base.sha ? "success" : "failure",
            },
            { name: "Build", conclusion: "success" },
          ],
        };
      return { statuses: [] };
    },
    base,
    head,
  );
}
