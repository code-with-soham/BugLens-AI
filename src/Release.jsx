import React, { useState, useRef, useEffect, useImperativeHandle } from "react";
import {
  GitCompareArrows,
  Sparkles,
  Download,
  Play,
  ArrowUpRight,
} from "lucide-react";
import { provider, readGit } from "./gitClient";
import { repository } from "./model";
import "./release.css";
const short = (c) => c.sha.slice(0, 7);
function download(report) {
  const link = document.createElement("a");
  const { history, ...snapshot } = report;
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }),
  );
  link.download = "buglens-release-" + short(report.head) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function Advice({ f = {}, user, report }) {
  const [result, set] = useState(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const language = report
    ? "Release"
    : f.rule === "ci"
      ? "CI"
      : f.path.endsWith(".json")
        ? "JSON"
        : /\.([cm]?ts)x?$/i.test(f.path)
          ? "TypeScript"
          : "JavaScript";
  function request() {
    if (!report)
      return { rule: f.rule, language, delta: f.state, consent: true };
    const { risk, rows, ci, notes, removed } = report;
    const count = (s, p) =>
      rows.filter(
        (x) => x.state === s && (!p || (x.priority === p && x.rule !== "ci")),
      ).length;
    return {
      rule: "release",
      risk,
      limited: !!(notes.length || removed),
      consent: true,
      counts: [
        count("New", "High"),
        count("New", "Medium"),
        count("Existing"),
        count("Cleared"),
        count("Uncertain"),
        ci.pass,
        ci.fail,
        ci.other,
      ],
    };
  }
  async function ask() {
    wait(true);
    warn("");
    try {
      set(await provider("fix", request(), AbortSignal.timeout(55000)));
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="relAdvice">
      {f.fix && <p>{f.fix}</p>}
      {result ? (
        <div>
          <strong>Gemini · Review before applying</strong>
          <p>{result.impact}</p>
          <pre>{result.example}</pre>
          <strong>
            {report ? "Verification checklist" : "Regression test"}
          </strong>
          <p>{result.test}</p>
        </div>
      ) : user ? (
        <>
          <small>
            Send only{" "}
            {report
              ? "signal counts, coverage status and risk"
              : language + " rule and change status"}{" "}
            to Gemini. Uses one daily AI request. No code or identifiers.
          </small>
          <button className="outline" disabled={busy} onClick={ask}>
            <Sparkles />
            {busy
              ? "Preparing suggestion…"
              : report
                ? "Generate Gemini release brief"
                : "Suggest fix with Gemini"}
          </button>
        </>
      ) : (
        <small>
          Sign in to ask Gemini for a fix example and regression test.
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Dashboard({ report: r, user }) {
  const [filter, select] = useState("All");
  const rows = r.rows.filter((f) => filter === "All" || f.state === filter);
  const url = "https://github.com/" + r.repo;
  const color =
    r.risk === "High" ? "#ff889f" : r.risk === "Review" ? "#ffd08b" : "#70e5cb";
  return (
    <div className="relBoard">
      <div className="relFlex">
        <strong>{r.sample ? "Sample · Checkout" : r.repo}</strong>
        <small>{new Date(r.time).toLocaleTimeString()}</small>
        <button className="outline" onClick={() => download(r)}>
          <Download />
          Export JSON
        </button>
      </div>
      <div className="relRoute">
        {[r.base, r.head].map((c, i) => (
          <div key={c.sha}>
            <small>
              {i ? "CANDIDATE" : "BASELINE"} · {short(c)}
            </small>
            <div>{c.subject}</div>
          </div>
        ))}
      </div>
      <div className="relSummary">
        <div
          className="relDial"
          style={{ "--risk": color, "--score": r.score * 3.6 + "deg" }}
        >
          <div>
            <b>{r.score}</b>
            <small>/ 100</small>
          </div>
        </div>
        <div>
          <h3 style={{ color }}>
            {r.risk === "Review" ? "Review required" : r.risk + " release risk"}
          </h3>
          <p>
            {r.scanned} of {r.total} eligible files read · {r.removed} removed ·{" "}
            {r.renamed} moved unchanged
          </p>
          <p>
            CI · {r.ci.pass} passed · {r.ci.fail} failed · {r.ci.other} other
          </p>
          {r.notes.length > 0 && <p className="relNote">{r.notes.join(" ")}</p>}
          <details>
            <summary>How is risk calculated?</summary>
            <p>
              New CI failures add 50 points, new high findings 35 and medium
              findings 15. Other failing checks add 30. The score caps at 100.
              High starts at 50. Lower scores require review when positive,
              coverage is limited or files were removed. This heuristic does not
              predict a failure probability.
            </p>
            <p>
              Matching uses file path, rule and expression text. Edited
              expressions and renames with edits may appear new. Cleared means a
              signal disappeared, without proof of a fix. Existing code findings
              do not add points.
            </p>
          </details>
        </div>
      </div>
      {user && <Advice report={r} user={user} />}
      <div className="relFlex">
        {["All", "New", "Existing", "Cleared", "Uncertain"].map((k) => (
          <button
            key={k}
            className="relFilter"
            aria-pressed={k === filter}
            onClick={() => select(k)}
          >
            {k} ·{" "}
            {k === "All"
              ? r.rows.length
              : r.rows.filter((f) => f.state === k).length}
          </button>
        ))}
      </div>
      {!rows.length && <p>No matching signals in the reviewed changes.</p>}
      {r.rows.map((f, i) => {
        const sha = f.state === "Cleared" ? r.base.sha : r.head.sha;
        return (
          <details
            className="relRow"
            key={i}
            hidden={filter !== "All" && filter !== f.state}
          >
            <summary>
              <span data-state={f.state}>{f.state}</span> {f.title}{" "}
              <small> · {f.rule === "ci" ? "CI" : f.priority}</small>
              {f.path && (
                <code>
                  {f.path} · L{f.line}
                </code>
              )}
            </summary>
            {!r.sample && (
              <a
                href={
                  url +
                  (f.path
                    ? "/blob/" +
                      sha +
                      "/" +
                      f.path.split("/").map(encodeURIComponent).join("/") +
                      "#L" +
                      f.line
                    : "/commit/" + sha + "/checks")
                }
                target="_blank"
                rel="noreferrer"
              >
                View on GitHub <ArrowUpRight size={14} />
              </a>
            )}
            {f.state !== "Cleared" && <Advice user={user} f={f} />}
          </details>
        );
      })}
    </div>
  );
}
export default function Release({ ref, initial, access, user }) {
  const [repo, setRepo] = useState(initial),
    [from, base] = useState(""),
    [to, head] = useState(""),
    [history, list] = useState([]),
    [report, show] = useState(),
    [error, warn] = useState(""),
    [busy, wait] = useState(""),
    [watch, monitor] = useState(false);
  const active = useRef(),
    input = useRef();
  useEffect(() => () => active.current?.terminate(), []);
  function stop() {
    active.current?.terminate();
    active.current = null;
    wait("");
    monitor(false);
  }
  function reset(value) {
    stop();
    setRepo(value);
    base("");
    head("");
    list([]);
    show(null);
    warn("");
  }
  useImperativeHandle(ref, () => ({
    pick(value) {
      reset(value);
      input.current.focus();
      input.current.scrollIntoView({ block: "center" });
    },
  }));
  function run(sample = false) {
    active.current?.terminate();
    show(null);
    warn("");
    wait("");
    if (sample) monitor(false);
    try {
      const name = sample ? "sample/checkout" : repository(repo);
      if (!name) throw Error("Enter a GitHub repository first.");
      if (!sample && [from, to].some((v) => v && !/^[a-f0-9]{40}$/i.test(v)))
        throw Error(
          "Use a full 40-character commit SHA or select a recent commit.",
        );
      const worker = new Worker(
        new URL("./release.worker.js", import.meta.url),
        { type: "module" },
      );
      active.current = worker;
      wait("Comparing snapshots…");
      function finish(msg) {
        if (active.current !== worker) return;
        stop();
        warn(msg);
      }
      worker.onerror = () => finish("Comparison interrupted. Try again.");
      worker.onmessage = ({ data }) => {
        if (active.current !== worker) return;
        if (data.progress) return wait(data.progress);
        if (data.error) return finish(data.error);
        worker.terminate();
        active.current = null;
        wait("");
        if (!sample) list(data.result.history);
        show({ ...data.result, repo: name, sample, time: Date.now() });
      };
      worker.postMessage({
        repo: name,
        access,
        from: from.toLowerCase(),
        to: to.toLowerCase(),
        sample,
      });
    } catch (e) {
      stop();
      warn(e.message);
    }
  }
  useEffect(() => {
    if (!watch || !report || report.sample || busy) return;
    const controller = new AbortController();
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const [now] = await readGit(
          { op: "head", repo: report.repo },
          access,
          AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        );
        if (!controller.signal.aborted && now.sha !== report.head.sha) run();
      } catch (e) {
        if (!controller.signal.aborted) {
          monitor(false);
          warn("Watch stopped. " + e.message);
        }
      }
    }, 120000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [watch, report, busy, access]);
  return (
    <section className="release">
      <div className="relFlex">
        <div className="relTitle">
          <small>RELEASE INTELLIGENCE</small>
          <h2>Regression radar</h2>
        </div>
        <button className="outline" onClick={() => run(true)}>
          <Play />
          Try sample
        </button>
      </div>
      <p>
        Compare the latest commit with its first parent, or choose two
        revisions. Review code changes and CI before shipping.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <div className="relFlex">
          <input
            ref={input}
            aria-label="Release repository"
            placeholder="owner/repository or GitHub URL"
            value={repo}
            onChange={(e) => reset(e.target.value)}
          />
          {busy ? (
            <button
              key="cancel"
              type="button"
              className="outline"
              onClick={stop}
            >
              Cancel scan
            </button>
          ) : (
            <button className="primary" type="submit">
              <GitCompareArrows />
              Compare release
            </button>
          )}
        </div>
        <details className="relOptions">
          <summary>Choose commits</summary>
          <div className="relPair">
            {[
              [from, base, "Baseline", "First parent"],
              [to, head, "Candidate", "Latest commit"],
            ].map(([value, set, label, hint]) => (
              <label key={label}>
                {label}
                <input
                  aria-label={label + " SHA"}
                  value={value}
                  placeholder={hint + " or full SHA"}
                  onChange={(e) => {
                    stop();
                    set(e.target.value.trim());
                    show(null);
                    warn("");
                  }}
                />
                {!!history.length && (
                  <select
                    aria-label={label + " history"}
                    value={history.some((c) => c.sha === value) ? value : ""}
                    onChange={(e) => {
                      stop();
                      set(e.target.value);
                      show(null);
                      warn("");
                    }}
                  >
                    <option value="">{hint}</option>
                    {history.map((c) => (
                      <option key={c.sha} value={c.sha}>
                        {short(c)} · {c.subject}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            ))}
          </div>
          <small>
            Leave blank for defaults. Recent commits appear after the first
            comparison.
          </small>
        </details>
      </form>
      <small>
        Static review · Up to 16 changed JS, TS, JSX, TSX or JSON files, 200 KB
        each. No code runs.
      </small>
      {busy && <div role="status">{busy}</div>}
      {error && <p role="alert">{error}</p>}
      {report && !report.sample && !to && (
        <button
          className="outline"
          aria-pressed={watch}
          onClick={() => monitor(!watch)}
        >
          {watch ? "Watching for commits · Stop" : "Watch new commits"}
        </button>
      )}
      {watch && (
        <small>
          Checks the default branch every 2 minutes while visible. Uses GitHub
          quota.
        </small>
      )}
      {report && <Dashboard report={report} user={user} />}
    </section>
  );
}
