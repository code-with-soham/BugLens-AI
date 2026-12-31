import Release from "./Release";
import { RepositoryPicker, BugFinder } from "./Repositories";
import { provider, readGit } from "./gitClient";
import React, { useState, useEffect } from "react";
import { GitBranch } from "lucide-react";
import { github, mapped } from "./github";
export default function GitHub({
  projects,
  issues,
  projectEdit,
  admin,
  user,
  touring,
  ...props
}) {
  const panel = React.useRef(null);
  const [pid, choose] = useState(""),
    [config, configure] = useState(),
    [access, change] = useState({}),
    [revision, reset] = useState(0);
  function replace(next) {
    change(next);
    reset((n) => n + 1);
  }
  useEffect(() => {
    if (!user || touring) return;
    let active = true;
    provider("status")
      .then((x) => {
        if (active) configure(x);
      })
      .catch(() => {
        if (active) configure({ configured: false });
      });
    return () => {
      active = false;
    };
  }, [user, touring]);
  const p =
    projects.find((x) => x.id === pid) ||
    projects.find((x) => x.repo) ||
    projects[0];
  return (
    <div className="studio">
      <div className="hero5">
        <GitBranch />
        <div>
          <small>INTEGRATIONS / GITHUB</small>
          <h2>GitHub workspace</h2>
          <p>Connect a repository, check code and sync issues.</p>
        </div>
        {p && (
          <select
            aria-label="GitHub project"
            value={p.id}
            onChange={(e) => choose(e.target.value)}
          >
            {projects.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        )}
        {admin && (
          <button className="outline" onClick={() => projectEdit(p)}>
            {p ? "Edit repository" : "New project"}
          </button>
        )}
      </div>
      <Release
        key={JSON.stringify([p?.id, p?.repo, revision, user?.email])}
        ref={panel}
        initial={p?.repo || ""}
        access={access}
        user={user}
      />
      <RepositoryPicker
        onCompare={(repo) => panel.current?.pick(repo)}
        {...{
          user,
          projects,
          admin,
          choose,
          access,
          change: replace,
          config,
          touring,
          ...props,
        }}
      />
      {p?.repo ? (
        <>
          <BugFinder
            key={"finder-" + p.id + p.repo + revision}
            p={p}
            access={access}
            items={issues.filter((i) => i.project === p.id)}
            {...props}
          />
          <Sync
            access={access}
            key={p.id + p.repo + revision}
            p={p}
            items={issues.filter((i) => i.project === p.id)}
            {...props}
          />
        </>
      ) : (
        <section>
          In project settings, paste a GitHub repository URL or enter
          owner/repository. Only workspace owners can change this.
        </section>
      )}
    </div>
  );
}
function Sync({ p, items, save, busy, issueEdit, access }) {
  const [token, auth] = useState(""),
    [result, list] = useState(),
    [page, go] = useState(1),
    [msg, report] = useState(""),
    [loading, wait] = useState(false),
    [num, number] = useState(""),
    [id, select] = useState("");
  const repo = p.repo,
    local = items.find((i) => i.id === id) || items[0];
  async function read(number = 0, page = 1) {
    if (token || (!access?.connected && !access?.token))
      return github(repo, token, number, null, page);
    const data = await readGit({ op: "issues", repo, number, page }, access);
    if (Array.isArray(data))
      return {
        rows: data.filter((x) => !x.pull_request),
        more: data.length === 20,
      };
    if (data.pull_request)
      throw Error("Choose an issue instead of a pull request.");
    return data;
  }
  async function run(fn) {
    wait(true);
    report("");
    try {
      await fn();
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  const load = (n) =>
    run(async () => {
      const response = await read(0, n);
      list(response);
      go(n);
    });
  const link = async (row, item) => {
    const values = mapped(repo, row, item);
    return item
      ? save("issues", "PATCH", item.id, values)
      : save("issues", "POST", "", { ...values, project: p.id });
  };
  function push() {
    const n = local.github?.number || 0;
    const body = n
      ? { state: local.status === "Resolved" ? "closed" : "open" }
      : { title: local.title, body: local.description };
    if (
      !window.confirm(
        "Send to GitHub · " +
          repo +
          (n ? " #" + n : " (new open issue)") +
          "\n\n" +
          JSON.stringify(body, null, 2),
      )
    )
      return;
    run(async () => {
      if (n) {
        const remote = await github(repo, token, n);
        if (remote.state === body.state) {
          await link(remote, local);
          return;
        }
      }
      const row = await github(repo, token, n, body);
      list(null);
      const saved = await save("issues", "PATCH", local.id, {
        github: mapped(repo, row).github,
      });
      report(
        "GitHub updated · #" +
          row.number +
          (saved ? " linked." : " — refresh and link this number manually."),
      );
    });
  }
  return (
    <fieldset disabled={loading || busy}>
      <section>
        <h3>Issue sync</h3>
        <div className="line5">
          <h3>
            <a
              href={"https://github.com/" + repo + "/issues"}
              target="_blank"
              rel="noreferrer"
            >
              {repo} ↗
            </a>
          </h3>
          <input
            type="password"
            aria-label="GitHub access token"
            autoComplete="off"
            placeholder="Optional GitHub token"
            value={token}
            onChange={(e) => {
              auth(e.target.value);
              list(null);
            }}
          />
          {token && (
            <button
              onClick={() => {
                auth("");
                list(null);
              }}
            >
              Clear
            </button>
          )}
          <button className="primary" onClick={() => load(1)}>
            Browse issues
          </button>
        </div>
        <p>
          Public reads need no token. Connected accounts can read authorized
          issues. For writes, use a fine-grained token scoped to this repository
          with Issues read or write access. Sent directly to GitHub and held in
          memory while this page is open. Imported text is visible to everyone
          in the workspace.
        </p>
      </section>
      {loading && <p role="status">Contacting GitHub…</p>}
      {msg && <p role="status">{msg}</p>}
      {result && (
        <section>
          <div className="line5">
            <h3>Remote issues · Page {page}</h3>
            <button disabled={page === 1} onClick={() => load(page - 1)}>
              Previous
            </button>
            <button disabled={!result.more} onClick={() => load(page + 1)}>
              Next
            </button>
          </div>
          <p>
            Imports up to 110 title characters and 2,000 description characters.
            Pull requests are excluded.
          </p>
          {!result.rows.length && <p>No issues on this page.</p>}
          {result.rows.map((row) => {
            const match = items.find((i) => i.github?.number === row.number);
            return (
              <div className="row5" key={row.number}>
                <small>
                  #{row.number} · {row.state}
                </small>
                <a
                  href={"https://github.com/" + repo + "/issues/" + row.number}
                  target="_blank"
                  rel="noreferrer"
                >
                  {row.title}
                </a>
                {match ? (
                  <button onClick={() => issueEdit(match)}>
                    BL-{match.id}
                  </button>
                ) : (
                  <button
                    className="outline"
                    onClick={() => run(() => link(row))}
                  >
                    Import
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
      <section>
        <h3>Local issue</h3>
        {!local ? (
          <p>Import or create an issue to start syncing.</p>
        ) : (
          <>
            <select
              aria-label="Local issue"
              value={local.id}
              onChange={(e) => {
                select(e.target.value);
                number("");
              }}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  BL-{i.id} · {i.title}
                </option>
              ))}
            </select>
            <p>
              Local · {local.status}{" "}
              {local.github && (
                <>
                  {" "}
                  / GitHub{" "}
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://github.com/" +
                      repo +
                      "/issues/" +
                      local.github.number
                    }
                  >
                    #{local.github.number} ↗
                  </a>{" "}
                  · {local.github.remoteState} as of{" "}
                  {new Date(local.github.synced).toLocaleString()}
                </>
              )}
            </p>
            <div className="line5">
              {local.github ? (
                <>
                  <button
                    className="outline"
                    onClick={() =>
                      run(async () =>
                        link(await read(local.github.number), local),
                      )
                    }
                  >
                    Pull status
                  </button>
                  <button
                    onClick={() =>
                      run(() =>
                        save("issues", "PATCH", local.id, { github: null }),
                      )
                    }
                  >
                    Unlink
                  </button>
                </>
              ) : (
                <>
                  <input
                    aria-label="GitHub issue number"
                    placeholder="Existing issue #"
                    type="number"
                    min="1"
                    value={num}
                    onChange={(e) => number(e.target.value)}
                  />
                  <button
                    className="outline"
                    disabled={!(+num > 0)}
                    onClick={() =>
                      run(async () => link(await read(+num), local))
                    }
                  >
                    Link & pull status
                  </button>
                </>
              )}
              <button
                className="primary"
                disabled={!token.trim()}
                onClick={push}
              >
                {local.github ? "Review status push" : "Review publication"}
              </button>
            </div>
            <p>
              Pulling a closed issue resolves it here. Pushing a resolved issue
              closes it on GitHub. Publishing creates an open issue with only
              the title and description. Check GitHub before retrying a failed
              write.
            </p>
          </>
        )}
      </section>
    </fieldset>
  );
}
