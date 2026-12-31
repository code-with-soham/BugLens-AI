import React, { useEffect, useRef, useState } from "react";
import {
  GitBranch,
  FolderGit2,
  LockKeyhole,
  ArrowUpRight,
  ScanSearch,
  RefreshCw,
} from "lucide-react";
import { provider, allRepos } from "./gitClient";
import "./repositories.css";
export function GitLogin({ link = false, config }) {
  const [status, set] = useState(config),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (config) set(config);
    else
      provider("status")
        .then(set)
        .catch(() => warn("Could not check GitHub sign-in."));
  }, [config]);
  return (
    <div className="gitLogin">
      <button
        className="outline"
        type="button"
        disabled={!status?.configured || busy}
        onClick={async () => {
          wait(true);
          try {
            const { url } = await provider("start", { link });
            location.assign(url);
          } catch (e) {
            warn(e.message);
            wait(false);
          }
        }}
      >
        <GitBranch />
        {link ? "Connect GitHub" : "Continue with GitHub"}
      </button>
      {status && !status.configured && (
        <small>
          GitHub sign-in is awaiting setup.{" "}
          {link ? "Browse public repositories below." : "Use email for now."}
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function RepositoryPicker({
  onCompare,
  user,
  projects,
  admin,
  busy,
  save,
  choose,
  access,
  change,
  config,
  touring,
}) {
  const [repos, set] = useState([]),
    [login, input] = useState(""),
    [filter, search] = useState(""),
    [vis, visibility] = useState("All"),
    [page, go] = useState(0),
    [error, warn] = useState(""),
    [loading, wait] = useState(false),
    [loaded, show] = useState(false),
    [token, enter] = useState(""),
    [target, select] = useState(""),
    [preview, inspect] = useState(false),
    [picked, pick] = useState(null),
    [name, rename] = useState("");
  const controller = useRef();
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (config?.login && !touring) load("", { connected: true });
  }, [config?.login, touring]);
  async function load(owner, credentials) {
    controller.current?.abort();
    const c = (controller.current = new AbortController());
    inspect(false);
    set([]);
    warn("");
    go(0);
    pick(null);
    search("");
    visibility("All");
    wait(true);
    show(true);
    change(
      config?.login && !credentials.token ? { connected: true } : credentials,
    );
    try {
      const summary = await allRepos(
        owner,
        credentials.connected
          ? { ...credentials, owner: config.login }
          : credentials,
        c.signal,
        (rows) => {
          if (!c.signal.aborted) set(rows);
        },
      );
      if (!c.signal.aborted && summary?.installations === 0)
        warn(
          "No GitHub App installations found. Use Manage repository access, install the app, then refresh to include private repositories.",
        );
    } catch (e) {
      if (!c.signal.aborted) warn(e.message);
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  function changePage(next) {
    // Remove private scan results whenever their repository leaves the selection.
    inspect(false);
    pick(null);
    select("");
    go(next);
  }
  const rows = repos.filter(
    (r) =>
      r.repo.toLowerCase().includes(filter.toLowerCase()) &&
      (vis === "All" || (vis === "Private") === r.private),
  );
  const connected = projects.find(
    (p) => p.repo?.toLowerCase() === picked?.repo.toLowerCase(),
  );
  async function connect() {
    if (connected) {
      choose(connected.id);
      requestAnimationFrame(() =>
        document
          .querySelector(".finder10")
          ?.scrollIntoView({ block: "center" }),
      );
      return;
    }
    const selected = projects.find((p) => p.id === target);
    if (
      selected?.repo &&
      !confirm(
        "Replace " +
          selected.repo +
          " with " +
          picked.repo +
          " on " +
          selected.name +
          "?",
      )
    )
      return;
    const values = target
      ? { repo: picked.repo }
      : { name: name.trim(), repo: picked.repo };
    if (await save("projects", target ? "PATCH" : "POST", target, values)) {
      choose(target || "");
      requestAnimationFrame(() =>
        document
          .querySelector(".finder10")
          ?.scrollIntoView({ block: "center" }),
      );
      pick(null);
      select("");
    }
  }
  return (
    <section className="sources10">
      <div className="line5">
        <FolderGit2 />
        <h3>Repository library</h3>
        {user && config?.login && <b>@{config.login}</b>}
        {user && config && !config.login && <GitLogin link config={config} />}
        {!user && (
          <a href="#login">
            Sign in to connect <ArrowUpRight />
          </a>
        )}
        {config?.login && (
          <button onClick={() => load("", { connected: true })}>
            <RefreshCw /> Refresh
          </button>
        )}
      </div>
      {user && (
        <p>
          {config?.login
            ? "Connected to @" + config.login + " for " + user.email + ". "
            : "Choose your own GitHub account for " + user.email + ". "}
          Sharing a project does not give teammates access to your private code.
        </p>
      )}
      {config?.login && (
        <p>
          To include private repositories, install the GitHub App and choose
          which repositories to allow. Then click Refresh.{" "}
          <a
            href={config.install || "https://github.com/settings/installations"}
            target="_blank"
            rel="noreferrer"
          >
            Manage repository access ↗
          </a>
        </p>
      )}
      {config?.canUnlink && (
        <button
          onClick={async () => {
            if (
              !confirm(
                "Remove GitHub sign-in and sign out other BugLens sessions? Linked projects will remain.",
              )
            )
              return;
            try {
              await provider("unlink", {});
              try {
                localStorage.setItem("bl-session-change", crypto.randomUUID());
              } catch {}
              location.reload();
            } catch (e) {
              warn(e.message);
            }
          }}
        >
          Unlink GitHub account
        </button>
      )}
      <div className="line5">
        <input
          aria-label="GitHub username"
          placeholder="GitHub username or organization"
          value={login}
          onChange={(e) => input(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && login.trim()) load(login.trim(), {});
          }}
        />
        <button
          className="outline"
          disabled={!login.trim()}
          onClick={() => load(login.trim(), {})}
        >
          Find public repos
        </button>
      </div>
      <details>
        <summary>Use a fine-grained read token</summary>
        <p>
          Use a token for the repositories you select with read access to
          Contents, Checks, Commit statuses and Issues. It goes directly to
          GitHub and stays in memory until you clear it or leave this page.
        </p>
        <div className="line5">
          <input
            type="password"
            autoComplete="off"
            aria-label="Repository read token"
            placeholder="Optional read token"
            value={token}
            onChange={(e) => enter(e.target.value)}
          />
          <button
            disabled={!token.trim()}
            className="outline"
            onClick={() => {
              load("", { token: token.trim() });
              enter("");
            }}
          >
            Load my repositories
          </button>
        </div>
      </details>
      {access.token && (
        <button
          onClick={() => {
            controller.current?.abort();
            set([]);
            change(config?.login ? { connected: true } : {});
            enter("");
            pick(null);
            wait(false);
            show(false);
          }}
        >
          Clear read token
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {loaded && !loading && !login && access.connected && (
        <p role="status">
          {repos.filter((x) => !x.private).length} public ·{" "}
          {repos.filter((x) => x.private).length} private · Only repositories
          accessible to your connected GitHub account are listed.
        </p>
      )}
      {loaded && (
        <>
          <div className="line5">
            <h3>
              {loading ? "Loading… " : ""}
              {rows.length} {rows.length === 1 ? "repository" : "repositories"}
            </h3>
            <input
              type="search"
              aria-label="Filter repositories"
              placeholder="Filter by name"
              value={filter}
              onChange={(e) => {
                search(e.target.value);
                changePage(0);
              }}
            />
            <select
              aria-label="Repository visibility"
              value={vis}
              onChange={(e) => {
                visibility(e.target.value);
                changePage(0);
              }}
            >
              {["All", "Public", "Private"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <div className="repos10">
            {rows.slice(page * 6, page * 6 + 6).map((r) => (
              <button
                key={r.id}
                aria-pressed={r.id === picked?.id}
                onClick={() => {
                  inspect(false);
                  pick(r);
                  rename(r.name.slice(0, 60));
                  select("");
                }}
              >
                {r.private ? <LockKeyhole /> : <GitBranch />}
                <span>
                  {r.repo}
                  <small>
                    {r.private ? "Private" : "Public"} · {r.language || "Code"}{" "}
                    · {r.branch}
                    {r.archived ? " · Archived" : ""}
                  </small>
                </span>
              </button>
            ))}
          </div>
          {rows.length > 6 && (
            <div className="line5">
              <button disabled={!page} onClick={() => changePage(page - 1)}>
                Previous
              </button>
              Page {page + 1} of {Math.ceil(rows.length / 6)}
              <button
                disabled={(page + 1) * 6 >= rows.length}
                onClick={() => changePage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
          {!loading && !rows.length && !error && (
            <p>
              No matches. Check the selected visibility and repository
              permissions.
            </p>
          )}
        </>
      )}
      {picked && (
        <div className="link10">
          <h3>{picked.repo}</h3>
          {!connected && (
            <>
              <button
                className="outline"
                aria-expanded={preview}
                onClick={() => inspect(!preview)}
              >
                <ScanSearch />{" "}
                {preview ? "Close preview" : "Scan without linking"}
              </button>
              {onCompare && (
                <button
                  type="button"
                  className="outline"
                  onClick={() => onCompare(picked.repo)}
                >
                  Compare commits
                </button>
              )}
              {preview && (
                <BugFinder
                  key={picked.id}
                  p={{ repo: picked.repo }}
                  access={access}
                  items={[]}
                />
              )}
            </>
          )}
          {connected ? (
            <button className="primary" onClick={connect}>
              Open {connected.name}
            </button>
          ) : admin ? (
            <>
              <p>
                Workspace members will see the repository name. Linking does not
                grant them GitHub access.
              </p>
              <div className="line5">
                <select
                  aria-label="Destination project"
                  value={target}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Create new project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {!target && (
                  <input
                    maxLength={60}
                    aria-label="New project name"
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                )}
                <button
                  disabled={busy || (!target && !name.trim())}
                  className="primary"
                  onClick={connect}
                >
                  {target ? "Link project" : "Create linked project"}
                </button>
              </div>
            </>
          ) : (
            <p>Ask the workspace owner to link this repository.</p>
          )}
        </div>
      )}
    </section>
  );
}

export function BugFinder({ p, access, save, busy, items, issueEdit }) {
  const worker = useRef();
  const [data, set] = useState(null),
    [findings, list] = useState([]),
    [running, wait] = useState(false),
    [error, warn] = useState(""),
    [limit, more] = useState(12);
  useEffect(() => () => worker.current?.terminate(), []);
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    wait(false);
  }
  function run() {
    stop();
    set(null);
    list([]);
    warn("");
    wait(true);
    more(12);
    const w = (worker.current = new Worker(
      new URL("./bug.worker.js", import.meta.url),
      { type: "module" },
    ));
    w.onerror = () => {
      warn("Worker could not complete the check. Retry this scan.");
      stop();
    };
    w.onmessage = ({ data: d }) => {
      if (worker.current !== w) return;
      if (d.type === "head") set({ ...d, scanned: 0, skipped: 0 });
      if (d.type === "progress") {
        set((s) => ({ ...s, scanned: d.scanned, skipped: d.skipped }));
        list((old) => [...old, ...d.findings]);
      }
      if (d.type === "done") {
        set((s) => ({ ...s, more: d.more }));
        wait(false);
        if (!d.more) stop();
      }
      if (d.type === "error") {
        warn(d.error);
        stop();
      }
    };
    w.postMessage({ repo: p.repo, access });
  }
  const failures =
    data?.runs.filter((x) =>
      [
        "failure",
        "failed",
        "error",
        "timed_out",
        "action_required",
        "startup_failure",
      ].includes(x.state),
    ) || [];
  const results = [
    ...failures.map((x) => ({
      rule: "ci",
      title: "GitHub check failed · " + x.name,
      fix: "Open the commit checks and inspect the failing job. Verify the fix on a new commit.",
      priority: "High",
    })),
    ...findings,
  ];
  const commit = data && "https://github.com/" + p.repo + "/commit/" + data.sha;
  return (
    <section className="finder10">
      <div className="line5">
        <ScanSearch />
        <h3>Bug finder</h3>
        <button
          className="primary"
          onClick={
            running
              ? () => {
                  stop();
                  warn(
                    "Scan stopped. Results cover only the files checked so far.",
                  );
                }
              : run
          }
        >
          {running ? "Stop scan" : "Check for bugs"}
        </button>
      </div>
      <p>
        {!p.id && (
          <strong>Private preview · No project or issue will be saved. </strong>
        )}
        {p.repo} · Check the latest default branch commit, GitHub checks and
        build statuses. Scan JavaScript, TypeScript and JSON in your browser, 12
        files at a time. No repository code runs or goes to Gemini.
      </p>
      {error && <p role="alert">{error}</p>}
      {running && !data && <p role="status">Reading the latest commit…</p>}
      {data && (
        <>
          <div className="line5">
            <a target="_blank" rel="noreferrer" href={commit}>
              {data.sha.slice(0, 8)} ↗
            </a>
            <strong>
              {data.scanned}/{data.total} eligible files checked
            </strong>
            <b>{results.length} findings</b>
          </div>
          <progress
            aria-label="Files checked"
            value={data.scanned}
            max={data.total || 1}
          />
          <p>
            {data.other} excluded (other formats, generated files or over 200
            KB) · {data.skipped} unreadable.{" "}
            {data.truncated && "GitHub tree truncated. Coverage is partial."}{" "}
            {data.partial && "Some CI data was unavailable or truncated."}{" "}
            {data.skipped > 0 &&
              "Check repository access and GitHub rate limits."}
          </p>
          <details>
            <summary>
              {data.runs.length} GitHub checks and statuses · {failures.length}{" "}
              failed
            </summary>
            {data.runs.map((r, i) => (
              <p key={i}>
                {r.name} · {r.state}
              </p>
            ))}
            {!data.runs.length && (
              <p>No check results available for this commit.</p>
            )}
          </details>
          {!running && data.more && worker.current && (
            <button
              className="outline"
              onClick={() => {
                wait(true);
                worker.current.postMessage({});
              }}
            >
              Scan next {Math.min(12, data.total - data.scanned - data.skipped)}{" "}
              files
            </button>
          )}
          {!running && !results.length && (
            <p>
              {data.scanned
                ? "No matching patterns in checked files."
                : "No source files checked."}{" "}
              A clean scan cannot rule out runtime errors.{" "}
              {p.id && <a href={"#app/Monitor/" + p.id}>Open Monitor ↗</a>}
            </p>
          )}
          {results.length > 0 && (
            <p>
              Review each finding. These checks can produce false positives.
              {p.id
                ? "Creating an issue shares its title and location with this workspace."
                : "Link a project to create issues."}
            </p>
          )}
          {results.slice(0, limit).map((f, i) => {
            const url = f.path
              ? "https://github.com/" +
                p.repo +
                "/blob/" +
                data.sha +
                "/" +
                f.path.split("/").map(encodeURIComponent).join("/") +
                "#L" +
                f.line
              : commit;
            const tag =
              "GitHub check · " +
              f.rule +
              " · " +
              url +
              (f.rule === "ci" ? " · " + f.title : "");
            const linked = items.find((x) => x.description?.includes(tag));
            return (
              <div key={i} className="finding10">
                <small>
                  {f.priority} · {f.rule}
                </small>
                <strong>{f.title}</strong>
                <a target="_blank" rel="noreferrer" href={url}>
                  {f.path ? f.path + ":" + f.line : "View commit checks"} ↗
                </a>
                <p>{f.fix}</p>
                {p.id && (
                  <button
                    disabled={busy}
                    className="outline"
                    onClick={() =>
                      linked
                        ? issueEdit(linked)
                        : save("issues", "POST", "", {
                            project: p.id,
                            title: (
                              f.title + (f.path ? " · " + f.path : "")
                            ).slice(0, 110),
                            description: (
                              tag +
                              "\n\n" +
                              f.fix +
                              "\n\nReview against the linked commit before changing code."
                            ).slice(0, 2000),
                            priority: f.priority,
                          })
                    }
                  >
                    {linked ? "View BL-" + linked.id : "Create issue"}
                  </button>
                )}
              </div>
            );
          })}
          {results.length > limit && (
            <button onClick={() => more(limit + 12)}>Show more findings</button>
          )}
        </>
      )}
    </section>
  );
}
