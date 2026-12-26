import React, { useState } from "react";
import { GitBranch } from "lucide-react";
import { github, mapped } from "./github";
export default function GitHub({
  projects,
  issues,
  projectEdit,
  admin,
  ...props
}) {
  const [pid, choose] = useState("");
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
          <h2>Issue sync</h2>
          <p>Bring in reports and reconcile status on demand.</p>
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
      {p?.repo ? (
        <Sync
          key={p.id + p.repo}
          p={p}
          items={issues.filter((i) => i.project === p.id)}
          {...props}
        />
      ) : (
        <section>
          In project settings, paste a GitHub repository URL or enter
          owner/repository. Only workspace owners can change this.
        </section>
      )}
    </div>
  );
}
function Sync({ p, items, save, busy, issueEdit }) {
  const [token, auth] = useState(""),
    [result, list] = useState(),
    [page, go] = useState(1),
    [msg, report] = useState(""),
    [loading, wait] = useState(false),
    [num, number] = useState(""),
    [id, select] = useState("");
  const repo = p.repo,
    local = items.find((i) => i.id === id) || items[0];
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
      const response = await github(repo, token, 0, null, n);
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
          Public reads need no token. For private repositories or writes, use a
          fine-grained token scoped to this repository with Issues read or write
          access. Sent directly to GitHub and held in memory while this page is
          open. Imported text is visible to everyone in the workspace.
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
                        link(
                          await github(repo, token, local.github.number),
                          local,
                        ),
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
                      run(async () =>
                        link(await github(repo, token, +num), local),
                      )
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
