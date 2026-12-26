import { headers } from "./teamApi";
import React, { useState, useEffect } from "react";
import {
  Search,
  Layers,
  ScanSearch,
  ArrowRight,
  Link2,
  Unlink,
  Database,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
import { localMatches, pairs, overlap, issueText } from "./similarity";
import "./discover.css";
const engines = {
  local: "On-device matching",
  atlas: "Atlas Vector Search · Gemini",
  hybrid: "Atlas + recent Gemini vectors",
  cosine: "Gemini · Exact comparison",
  pairs: "Gemini · Pairwise comparison",
  none: "No candidates",
};
const percent = (n) => Math.round(n * 100) + "%";
async function remote(params) {
  const response = await fetch("/api?resource=similar", {
    method: "POST",
    headers: {
      ...headers(),
      "Content-Type": "application/json",
      "X-BugLens": "1",
    },
    body: JSON.stringify({ ...params, consent: true }),
  });
  if (response.status === 401) throw Error("Session expired. Sign in again.");
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Search unavailable.");
  return data;
}
function Consent({ checked, change }) {
  return (
    <label className="sharing">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
      <span>
        Use Gemini embeddings. Send the query and issue titles and descriptions
        in this scope to Google. Free-tier data may improve Google products.
        Exclude sensitive text.
      </span>
    </label>
  );
}
export function DraftCheck({ issues, user, item = {} }) {
  const [input, set] = useState({
      title: item.title || "",
      description: item.description || "",
      project: item.project || "",
    }),
    [checked, check] = useState(false),
    [result, show] = useState(),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const ref = React.useRef();
  useEffect(() => {
    const form = ref.current.closest("form");
    function read(event) {
      if (
        event &&
        !["title", "description", "project"].includes(event.target.name)
      )
        return;
      if (event?.target.name === "project") check(false);
      const { title, description, project } = Object.fromEntries(
        new FormData(form),
      );
      set({ title, description, project });
      show(null);
      warn("");
    }
    read();
    form.addEventListener("input", read);
    return () => form.removeEventListener("input", read);
  }, [item.id, item.title, item.description, issues]);
  const rows = issues.filter(
    (i) => i.project === input.project && i.id !== item.id && !i.duplicateOf,
  );
  const text = issueText(input);
  const key = input.project + "|" + text;
  const active = checked && result?.key === key ? result : null;
  const matches =
    active?.matches ||
    localMatches(rows, input.title || "")
      .filter((x) => x.score >= 0.67)
      .slice(0, 3);
  async function compare() {
    wait(true);
    warn("");
    try {
      show({
        ...(await remote({
          mode: "draft",
          query: text,
          project: input.project,
          exclude: item.id || "",
        })),
        key,
      });
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div ref={ref} className="draftCheck">
      {rows.length > 0 && text.length > 2 && (
        <>
          <strong>
            <Layers />
            Duplicate check
          </strong>
          {matches.map((m) => {
            const hit = rows.find((i) => i.id === m.id);
            return hit ? (
              <details key={m.id}>
                <summary>
                  BL-{hit.id} · {hit.title} · {percent(m.score)}
                </summary>
                {hit.description || hit.status}
              </details>
            ) : null;
          })}
          <small>
            {engines[active?.engine || "local"]} ·{" "}
            {active?.remaining
              ? active.remaining + " pending. Check again."
              : matches.length
                ? "Review before saving."
                : "No strong match."}
          </small>
          {user && (
            <>
              <Consent checked={checked} change={check} />
              <button
                type="button"
                disabled={!checked || busy}
                className="outline"
                onClick={compare}
              >
                <Sparkles />
                {busy ? "Checking…" : "Check with Gemini"}
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}
export default function Discover({
  user,
  issues,
  projects,
  save,
  issueEdit,
  busy,
  pid,
}) {
  const [mode, choose] = useState("search"),
    [project, scope] = useState(pid || ""),
    [q, query] = useState(""),
    [ai, check] = useState(false),
    [response, show] = useState(),
    [pending, wait] = useState(false),
    [error, warn] = useState(""),
    [status, filter] = useState("All"),
    [broad, expand] = useState(false),
    [cutoff, limit] = useState(0.78);
  const signature = JSON.stringify(
    issues.map(({ id, title, description, project }) => [
      id,
      title,
      description,
      project,
    ]),
  );
  useEffect(() => {
    show(null);
  }, [signature]);
  const rows = issues.filter((i) => !project || i.project === project);
  const byId = new Map(rows.map((i) => [i.id, i]));
  const scan = mode === "duplicates";
  const linked = rows.filter((i) => i.duplicateOf);
  const reset = () => {
    show(null);
    warn("");
    filter("All");
    expand(false);
  };
  async function run(e) {
    e.preventDefault();
    if (pending) return;
    wait(true);
    warn("");
    show(null);
    try {
      if (ai) show(await remote({ query: scan ? "" : q, project, mode }));
      else
        show({
          engine: "local",
          matches: scan
            ? pairs(rows, (a, b) => overlap(a.title, b.title), 0.6)
            : localMatches(rows, q),
        });
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  function card(i) {
    return (
      <button className="matchCard" onClick={() => issueEdit(i)}>
        <span>
          <small>
            BL-{i.id} · {projects.find((p) => p.id === i.project)?.name}
          </small>
          <ArrowUpRight />
        </span>
        <b>{i.title}</b>
        <span>
          {i.status} · {i.priority}
        </span>
        {i.description && <p>{i.description.slice(0, 230)}</p>}
      </button>
    );
  }
  const output = [
    ...(response?.matches || []),
    ...(broad ? response?.broader || [] : []),
  ].filter((m) => {
    const i = byId.get(m.id);
    return (
      i &&
      (status === "All" || status === i.status) &&
      (!scan ||
        (!i.duplicateOf &&
          byId.has(m.original) &&
          !byId.get(m.original).duplicateOf &&
          m.score >= cutoff))
    );
  });
  return (
    <div className="discovery">
      <div className="heading">
        <div>
          <small>Workspace / Search</small>
          <h2>Find related issues</h2>
          <span>
            Describe a symptom or compare reports across your projects.
          </span>
        </div>
        <div className="constellation" aria-hidden="true">
          {Array.from({ length: 32 }, (_, i) => (
            <i
              key={i}
              style={{
                "--angle": i * 137 + "deg",
                "--radius": 18 + 2.9 * i + "px",
                "--delay": -i * 0.16 + "s",
              }}
            />
          ))}
        </div>
      </div>
      <div className="tabs">
        {[
          ["search", "Semantic search", Search],
          ["duplicates", "Duplicates", Layers],
        ].map(([key, label, Icon]) => (
          <button
            disabled={pending}
            className={mode === key ? "active" : ""}
            key={key}
            onClick={() => {
              choose(key);
              reset();
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      <section className="finder">
        <form onSubmit={run}>
          <div className="flex">
            <h3>
              {scan ? "Compare within each project" : "Search by meaning"}
            </h3>
            <select
              disabled={pending}
              aria-label="Project scope"
              value={project}
              onChange={(e) => {
                scope(e.target.value);
                check(false);
                reset();
              }}
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="searchline">
            {scan ? (
              <span>
                <ScanSearch />
                {rows.length} issues · Review before linking
              </span>
            ) : (
              <input
                aria-label="Describe the bug"
                disabled={pending}
                required
                value={q}
                maxLength={400}
                onChange={(e) => {
                  query(e.target.value);
                  reset();
                }}
                placeholder="e.g. Nothing happens when I tap Pay"
              />
            )}
            <button
              className="primary"
              disabled={pending || !rows.length || (!scan && !q.trim())}
            >
              {pending ? "Comparing…" : scan ? "Scan issues" : "Search"}
              <ArrowRight />
            </button>
          </div>
          {!rows.length && (
            <p>Create an issue in this scope to start comparing reports.</p>
          )}
          {!user && !scan && (
            <div className="suggestions">
              {[
                "Payment button not responding",
                "Blank page after sign in",
                "Basket resets",
              ].map((h) => (
                <button
                  type="button"
                  key={h}
                  onClick={() => {
                    query(h);
                    reset();
                  }}
                >
                  {h}
                </button>
              ))}
            </div>
          )}
          {user ? (
            <fieldset disabled={pending}>
              <Consent
                checked={ai}
                change={(v) => {
                  check(v);
                  reset();
                }}
              />
            </fieldset>
          ) : (
            <p className="guest">
              <ShieldCheck />
              On-device word matching ·{" "}
              <a href="#login">Sign in for Gemini and Atlas</a>
            </p>
          )}
          {user && !ai && (
            <small>
              On-device word matching is active. Enable Gemini for semantic
              results.
            </small>
          )}
        </form>
      </section>
      {error && <p role="alert">{error}</p>}
      {response && (
        <>
          <div className="flex resultHeader">
            <strong>
              {output.length} {scan ? "possible duplicates" : "results"}
            </strong>
            {scan ? (
              <select
                aria-label="Minimum similarity"
                value={cutoff}
                onChange={(e) => limit(+e.target.value)}
              >
                {[0.78, 0.85, 0.92].map((n) => (
                  <option key={n} value={n}>
                    {percent(n)}+ similarity
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label="Filter results"
                value={status}
                onChange={(e) => filter(e.target.value)}
              >
                {["All", "Open", "In progress", "In review", "Resolved"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            )}
          </div>
          <small className="engine">
            <Database />
            {engines[response.engine]}
            {response.status && response.status !== "ready"
              ? " · Atlas " + response.status
              : ""}
          </small>
          {!!response.broader?.length && (
            <button className="widen" onClick={() => expand(!broad)}>
              {broad
                ? "Hide broader matches"
                : "Show broader matches (" + response.broader.length + ")"}
            </button>
          )}
          {response.remaining ? (
            <p>
              {response.remaining} more issues to index. Run again to continue.
            </p>
          ) : (
            <>
              <p>
                Similarity measures overlap in meaning or words. Review the
                evidence before linking.
              </p>
              {!output.length && (
                <section>
                  No matches in this view. Try another description or adjust the
                  filters.
                </section>
              )}
              {output.map((m) => {
                const issue = byId.get(m.id);
                return (
                  <section key={m.id + "-" + m.original} className="match">
                    <div className="matchTop">
                      <b>{percent(m.score)} similarity</b>
                      <progress value={m.score} max="1" />
                      {scan && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            save("issues", "PATCH", issue.id, {
                              duplicateOf: m.original,
                            })
                          }
                        >
                          <Link2 />
                          Link BL-{issue.id} to BL-{m.original}
                        </button>
                      )}
                    </div>
                    <div className={scan ? "twins" : ""}>
                      {scan && card(byId.get(m.original))}
                      {card(issue)}
                    </div>
                  </section>
                );
              })}
            </>
          )}
        </>
      )}
      {!response && !pending && !error && (
        <div className="hint">
          <Sparkles />
          <div>
            <b>{scan ? "Keep both reports" : "Use your own words"}</b>
            <p>
              {scan
                ? "Compare related reports side by side. Linking keeps both histories and can be undone."
                : "Include the action and the unexpected result. Select a project to narrow your search."}
            </p>
          </div>
        </div>
      )}
      {scan && linked.length > 0 && (
        <section className="links">
          <h3>Linked duplicates</h3>
          {linked.map((i) => (
            <div key={i.id} className="flex">
              <button onClick={() => issueEdit(i)}>
                BL-{i.id} · {i.title} → BL-{i.duplicateOf}
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  save("issues", "PATCH", i.id, { duplicateOf: "" })
                }
              >
                <Unlink />
                Unlink
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
