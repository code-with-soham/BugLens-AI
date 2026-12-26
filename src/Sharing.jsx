import React, { useState } from "react";
import { Mail, Share2, Radio, ArrowRight } from "lucide-react";
import { teamApi, switchSpace, liveProject } from "./teamApi";
import "./sharing.css";

export function Share({ data, list, pid: initial }) {
  const owned = list.filter((t) => t.admin);
  const [pid, pick] = useState(initial || ""),
    [tid, target] = useState(""),
    [msg, show] = useState(""),
    [busy, wait] = useState(false);
  const project = data.projects.find((p) => p.id === pid);
  const count = data.issues.filter((i) => i.project === pid).length;
  const shared = (t) => project?.sharedWith?.includes(t.id);
  const team = owned.find((t) => t.id === tid && !shared(t));
  async function change(t, remove) {
    if (
      !window.confirm(
        remove
          ? "Stop sharing " +
              project.name +
              " with " +
              t.name +
              "? The original stays in Personal."
          : "Give all current and future members of " +
              t.name +
              " live access to " +
              project.name +
              " and its " +
              count +
              " issues, including notes, reports and attachments?",
      )
    )
      return;
    wait(true);
    try {
      await teamApi(remove ? "unshare" : "share", {
        id: t.id,
        project: pid,
        version: data.version,
      });
      if (remove) location.reload();
      else switchSpace(t.id, "Overview/" + pid, pid);
    } catch (e) {
      show(e.message);
      wait(false);
    }
  }
  return (
    <section className="share7">
      <div className="line5">
        <Share2 />
        <h3>Share a personal project</h3>
        <small>LIVE SYNC</small>
      </div>
      <p>
        One project, shared across workspaces. Members can view attachments and
        edit issues. Changes appear in Personal and every connected team.
      </p>
      {!owned.length ? (
        <p>Create a team below to start sharing.</p>
      ) : !data.projects.length ? (
        <a href="#app/Projects">Create a personal project first →</a>
      ) : (
        <>
          <div className="line5">
            <select
              disabled={busy}
              aria-label="Personal project"
              value={pid}
              onChange={(e) => {
                pick(e.target.value);
                target("");
                show("");
              }}
            >
              <option value="">Select project</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.sharedWith?.length ? " · Live" : ""}
                </option>
              ))}
            </select>
            <ArrowRight />
            <select
              disabled={busy}
              aria-label="Destination team"
              value={tid}
              onChange={(e) => target(e.target.value)}
            >
              <option value="">Select team</option>
              {owned
                .filter((t) => !shared(t))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.members.length} members
                  </option>
                ))}
            </select>
            <button
              className="primary"
              disabled={!project || !team || busy}
              onClick={() => change(team, false)}
            >
              Share live {project ? "· " + count + " issues" : ""}
            </button>
          </div>
          {owned.filter(shared).map((t) => (
            <div className="row5" key={t.id}>
              <Radio />
              <b>{t.name}</b>
              <button
                className="outline"
                onClick={() => switchSpace(t.id, "Overview/" + pid, pid)}
              >
                Open live
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={() => change(t, true)}
              >
                Stop sharing
              </button>
            </div>
          ))}
        </>
      )}
      {msg && <p role="alert">{msg}</p>}
    </section>
  );
}
export function LiveProjects({ team, tab }) {
  const pid = liveProject();
  if (
    !pid &&
    (!team.linked?.length || !["Team", "Overview", "Projects"].includes(tab))
  )
    return null;
  return (
    <div className="studio live8">
      <section className="share7">
        <div className="line5">
          <Radio />
          <h3>
            {pid
              ? "Live · " +
                (team.linked?.find((p) => p.id === pid)?.name ||
                  "Shared project")
              : "Live projects"}
          </h3>
          {pid && (
            <button
              className="outline"
              onClick={() => switchSpace(team.id, "Projects")}
            >
              All team projects
            </button>
          )}
        </div>
        {!pid &&
          team.linked.map((p) => (
            <div className="row5" key={p.id}>
              <i style={{ background: p.color }} />
              <b>{p.name}</b>
              <button
                className="outline"
                onClick={() => switchSpace(team.id, "Overview/" + p.id, p.id)}
              >
                Open live <ArrowRight />
              </button>
            </div>
          ))}
      </section>
    </div>
  );
}
export function Invite({ team, run }) {
  const [email, edit] = useState("");
  return (
    <section className="share7">
      <div className="line5">
        <Mail />
        <h3>Invite by email</h3>
        <small>24 HOURS</small>
      </div>
      <p>
        Only the invited account can join. A new invitation replaces the
        previous link or code.
      </p>
      {team.emailReady ? (
        <div className="line5">
          <input
            type="email"
            aria-label="Recipient email"
            placeholder="teammate@example.com"
            value={email}
            onChange={(e) => edit(e.target.value)}
          />
          <button
            className="primary"
            disabled={!email.trim()}
            onClick={() => run("email", email.trim())}
          >
            Send invitation
          </button>
        </div>
      ) : (
        <p>
          Email delivery is awaiting sender setup. Use New invite below to share
          a single-use code.
        </p>
      )}
    </section>
  );
}
