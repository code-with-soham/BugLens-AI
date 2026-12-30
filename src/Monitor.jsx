import React, { useEffect, useState } from "react";
import {
  Radio,
  Copy,
  Terminal,
  ArrowUpRight,
  Activity,
  Settings2,
  FlaskConical,
  ScanSearch,
  Film,
} from "lucide-react";
import { headers } from "./teamApi";
import "./monitor.css";
import Replay, { ReplaySetup } from "./Replay";
import Investigation from "./Investigation";

async function request(id, op = "", body, signal) {
  const response = await fetch("/api?resource=monitor&id=" + id + "&op=" + op, {
    method: body ? "POST" : "GET",
    headers: {
      ...headers(),
      "X-BugLens": "1",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => null))?.error ||
        (response.status === 403
          ? "Access ended."
          : "Unable to refresh monitoring."),
    );
  return response.json();
}
function useMonitor(id) {
  const [data, set] = useState(),
    [status, show] = useState("Connecting"),
    [error, warn] = useState(""),
    [pending, wait] = useState(false),
    [tick, refresh] = useState(0);
  useEffect(() => {
    if (!id || pending) return;
    let timer,
      controller,
      stopped = false;
    async function listen() {
      if (document.hidden || stopped) return;
      const c = (controller = new AbortController());
      let delay = 800;
      try {
        const next = await request(id, "", undefined, c.signal);
        if (c.signal.aborted) return;
        set(next);
        if (!next.origin) {
          show("Inactive");
          return;
        }
        const r = await fetch(
          "/api?resource=monitor&id=" +
            id +
            "&op=watch&version=" +
            next.state.version,
          { headers: headers(), signal: c.signal },
        );
        if (!r.ok) throw Error();
        if (c.signal.aborted) return;
        show("Live");
        await r.text();
      } catch {
        if (c.signal.aborted) return;
        show("Reconnecting");
        delay = 5000;
        set(undefined);
      }
      if (!c.signal.aborted) timer = setTimeout(listen, delay);
    }
    function restart() {
      clearTimeout(timer);
      controller?.abort();
      listen();
    }
    document.addEventListener("visibilitychange", restart);
    listen();
    return () => {
      stopped = true;
      controller?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [id, pending, tick]);
  async function update(op, body = {}) {
    warn("");
    wait(true);
    try {
      set(await request(id, op, body));
      return true;
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  return {
    data,
    status,
    error,
    pending,
    update,
    retry: () => refresh((t) => t + 1),
  };
}

export default function Monitor({
  projects,
  project,
  user,
  goto,
  projectEdit,
  admin,
  ...props
}) {
  const current = project || projects[0];
  return (
    <div className="studio monitor8">
      <div className="hero5">
        <Radio />
        <div>
          <small>BROWSER SDK · JAVASCRIPT</small>
          <h2>Production monitor</h2>
          <p>Trace browser failures from first occurrence to issue.</p>
        </div>
        {user && current && (
          <select
            aria-label="Monitored project"
            value={current.id}
            onChange={(e) => goto("Monitor", e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {!user ? (
        <>
          <div className="line5">
            <h3>Sample telemetry · Local preview</h3>
            <a className="primary" href="#login">
              Sign in to connect a site
            </a>
          </div>
          <Preview />
        </>
      ) : !current ? (
        <section>
          <h3>Choose a home for browser errors</h3>
          <p>Monitoring belongs to a single project.</p>
          {admin && (
            <button className="primary" onClick={() => projectEdit()}>
              Create project
            </button>
          )}
        </section>
      ) : (
        <Connected key={current.id} id={current.id} {...props} />
      )}
    </div>
  );
}
function Connected({ id, ...props }) {
  const { data, status, error, pending, update, retry } = useMonitor(id);
  const [origin, change] = useState(""),
    [settings, toggle] = useState(false),
    [copied, copy] = useState("");
  if (!data)
    return (
      <section role="status">
        {status}… <button onClick={retry}>Retry</button>
      </section>
    );
  const snippet =
    '<script src="' +
    location.origin +
    '/buglens.js" data-key="' +
    data.key +
    (data.replayToken ? '" data-replay="' + data.replayToken : "") +
    '" data-release="1.0.0" data-environment="production"><' +
    "/script>";
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!data.origin ? (
        <section className="start8">
          <Terminal />
          <h3>Connect your first website</h3>
          {data.admin ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await update("enable", { origin })) toggle(true);
              }}
            >
              <p>
                Enter the exact origin that runs your app. Include the port for
                localhost.
              </p>
              <div className="line5">
                <input
                  aria-label="Website origin"
                  type="url"
                  placeholder="https://your-app.com"
                  required
                  value={origin}
                  onChange={(e) => change(e.target.value)}
                />
                <button disabled={pending} className="primary">
                  Get install code <ArrowUpRight />
                </button>
              </div>
              <p>
                By default, only error categories, script filenames, source
                positions and release labels are collected. Use public labels
                and filenames.
              </p>
            </form>
          ) : (
            <p>Ask the project owner to connect a website.</p>
          )}
        </section>
      ) : (
        <>
          <div className="line5">
            <span className="badge8" role="status">
              {status}
            </span>
            <h3>{data.origin}</h3>
            {data.admin && (
              <>
                <button disabled={pending} onClick={() => update("test")}>
                  <FlaskConical /> Add sample
                </button>
                <button onClick={() => toggle(!settings)}>
                  <Settings2 /> Setup
                </button>
              </>
            )}
          </div>
          {settings && data.admin && (
            <section>
              <div className="line5">
                <h3>Install before your app scripts</h3>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(snippet);
                      copy("Copied");
                    } catch {
                      copy("Select code manually");
                    }
                  }}
                >
                  <Copy />
                  {copied || "Copy script"}
                </button>
              </div>
              <pre>{snippet}</pre>
              <ReplaySetup
                enabled={!!data.replayToken}
                pending={pending}
                change={(enabled) => {
                  copy("");
                  update("replay", { enabled });
                }}
              />
              <p>
                Update the release on each build. Allow this domain for scripts
                and connections in your site policy. To verify installation, run{" "}
                <code>
                  setTimeout(() =&gt; &#123; throw new Error("Test") &#125;, 0)
                </code>{" "}
                on your connected test page. Add sample only checks the
                dashboard.
              </p>
              <div className="line5">
                <button
                  disabled={pending}
                  onClick={() => {
                    if (
                      confirm(
                        "Invalidate your installed script key? Replace the snippet after rotation.",
                      )
                    ) {
                      copy("");
                      update("rotate");
                    }
                  }}
                >
                  Rotate public key
                </button>
                <button
                  disabled={pending}
                  onClick={() => {
                    if (
                      confirm(
                        "Stop collection and permanently delete this project’s monitoring history?",
                      )
                    ) {
                      copy("");
                      update("disable");
                    }
                  }}
                >
                  Disconnect & erase
                </button>
              </div>
            </section>
          )}
          <Feed
            data={data}
            id={id}
            {...{ pending, update, error }}
            {...props}
          />
        </>
      )}
    </>
  );
}
function Preview() {
  const [n, increment] = useState(0);
  const [now] = useState(Date.now);
  const groups = ["checkout.js", "search.js", "account.js"].map(
    (source, i) => ({
      source,
      kind: i === 1 ? "rejection" : "error",
      category: ["Property access", "Network failure", "Undefined variable"][i],
      type: i === 2 ? "ReferenceError" : "TypeError",
      line: 42 + i,
      column: 9,
      environment: "production",
      release: "1.4.0",
      fingerprint: ["a19f7344", "ba88d42c", "ce155d44"][i],
      hits: [11 + n, 6, 2][i],
      first: now - 2700000,
      last: i === 0 && n ? Date.now() : now - 60000 * (i * 4 + 1),
    }),
  );
  const history = [
    n,
    4,
    0,
    1,
    0,
    3,
    0,
    0,
    0,
    2,
    0,
    0,
    0,
    0,
    0,
    5,
    0,
    1,
    0,
    3,
  ].map((count, i) => ({ minute: Math.floor(now / 60000) - i, count }));
  return (
    <>
      <button className="primary" onClick={() => increment(n + 1)}>
        Simulate repeat error
      </button>
      <Feed data={{ groups, total: 19 + n, history }} />
    </>
  );
}
const stamp = (value) => new Date(value).toLocaleString();
function Feed({
  data,
  id,
  issues = [],
  issueEdit,
  save,
  busy,
  pending,
  update,
  error,
}) {
  const [selected, pick] = useState(""),
    [query, search] = useState(""),
    [now, time] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => time(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  const minute = Math.floor(Math.max(now, data.groups[0]?.last || 0) / 60000);
  const bars = Array.from(
    { length: 60 },
    (_, i) =>
      data.history.find((h) => h.minute === minute - 59 + i)?.count || 0,
  );
  const rows = data.groups.filter((g) =>
    [
      g.type,
      g.category,
      g.source,
      g.release,
      g.environment,
      g.kind,
      g.fingerprint,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const g = rows.find((r) => r.fingerprint === selected) || rows[0];
  const showReplay = g && (!id || g.sample || data.admin);
  const marker = g && "Fingerprint #" + g.fingerprint;
  const issue =
    g &&
    issues.find((i) => i.project === id && i.description?.includes(marker));
  const location = g && g.source + ":" + g.line + ":" + g.column;
  function file(report) {
    save("issues", "POST", "", {
      project: id,
      title: (g.type + " · " + g.category + " in " + location).slice(0, 110),
      description: [
        marker,
        data.origin,
        location,
        g.kind + " · " + g.environment + " · " + g.release,
        g.hits + " occurrences",
        "First seen " + stamp(g.first),
        "Last seen " + stamp(g.last),
        ...(report
          ? [
              "",
              "Incident assessment · " +
                report.model +
                " · " +
                report.snapshot.hits +
                " events",
              "Severity · " + report.severity + " — " + report.rationale,
              "Possible cause · " + report.hypothesis,
              "Verify · " + report.check,
              "Suggested change · " + report.fix,
              "Test · " + report.test,
            ]
          : []),
      ]
        .join("\n")
        .slice(0, 2000),
      priority: report?.severity || "Medium",
    });
  }
  return (
    <>
      <section className="pulse8">
        <div className="line5">
          <Activity />
          <h3>Events per minute</h3>
          <b>{bars.reduce((a, b) => a + b, 0)} last hour</b>
          <span>{data.total} total</span>
        </div>
        <div className="bars8">
          {bars.map((v, i) => (
            <i
              key={i}
              title={stamp((minute - 59 + i) * 60000) + " · " + v}
              style={{
                height: Math.max(3, (v / Math.max(1, ...bars)) * 100) + "%",
                opacity: v ? 1 : 0.18,
              }}
            />
          ))}
        </div>
        <div className="line5">
          <small>59 min ago</small>
          <small>Includes samples</small>
          <small>Now</small>
        </div>
      </section>
      <div className="split5">
        <section>
          <div className="line5">
            <h3>Recent groups · {rows.length}</h3>
            <input
              type="search"
              aria-label="Filter errors"
              placeholder="Filter by file, release, type…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="list8">
            {rows.map((r) => (
              <button
                key={r.fingerprint}
                aria-pressed={g === r}
                onClick={() => pick(r.fingerprint)}
              >
                <span>
                  <strong>
                    {r.sample ? "Sample · " : ""}
                    {r.category}
                  </strong>
                  <small>
                    {r.source} · {r.environment}
                  </small>
                </span>
                <b>
                  {r.report?.severity} ×{r.hits}
                </b>
              </button>
            ))}
          </div>
          {!rows.length && (
            <p>
              {query ? "No matching groups." : "Waiting for the first error."}
            </p>
          )}
          <small>Latest 50 fingerprints · Most recent first</small>
        </section>
        <section>
          {g ? (
            <>
              <small>
                {g.kind === "error"
                  ? "Uncaught exception"
                  : "Unhandled promise rejection"}
              </small>
              <h2>
                {g.type} · {g.category}
              </h2>
              <pre>{location}</pre>
              {Object.entries({
                Release: g.release,
                Environment: g.environment,
                "First seen": stamp(g.first),
                "Last seen": stamp(g.last),
                Fingerprint: g.fingerprint,
              }).map(([label, value]) => (
                <div className="pair8" key={label}>
                  <small>{label}</small>
                  {value}
                </div>
              ))}
              <div className="line5" style={{ marginTop: 16 }}>
                <button
                  className="primary"
                  onClick={() => {
                    pick(g.fingerprint);
                    const panel = document.querySelector(".investigate8");
                    panel?.focus({ preventScroll: true });
                    panel?.scrollIntoView({ block: "start" });
                  }}
                >
                  <ScanSearch />{" "}
                  {g.report ? "View investigation" : "Investigate"}
                </button>
                {showReplay && (
                  <button
                    className="outline"
                    onClick={() => {
                      pick(g.fingerprint);
                      const panel = document.querySelector(".replayD");
                      panel?.focus({ preventScroll: true });
                      panel?.scrollIntoView({ block: "start" });
                    }}
                  >
                    <Film /> Session replay
                  </button>
                )}
                {id && (
                  <button
                    className="outline"
                    disabled={busy}
                    onClick={() => (issue ? issueEdit(issue) : file())}
                  >
                    {issue ? "View issue" : "Create issue"} <ArrowUpRight />
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <Radio />
              <h3>Incident details</h3>
              <p>
                Choose a fingerprint to inspect its source, release and timing.
              </p>
            </>
          )}
        </section>
      </div>
      {showReplay && (
        <Replay
          key={g.fingerprint + "-" + Boolean(g.replay)}
          group={g}
          guest={!id}
          enabled={!!data.replayToken}
          pin={() => pick(g.fingerprint)}
        />
      )}
      {g && (
        <Investigation
          key={g.fingerprint}
          group={g}
          admin={data.admin}
          guest={!id}
          pending={pending}
          update={update}
          error={error}
          pin={() => pick(g.fingerprint)}
          file={id && !issue ? file : null}
          busy={busy}
        />
      )}
    </>
  );
}
