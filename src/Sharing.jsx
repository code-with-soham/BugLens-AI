import React, { useState } from "react";
import { Mail, Share2, ArrowRight } from "lucide-react";
import { teamApi, switchSpace } from "./teamApi";
import "./sharing.css";
export function Share({ data, list, pid: initial }) {
  const owned = list.filter((t) => t.admin);
  const [pid, pick] = useState(initial || ""),
    [tid, target] = useState(""),
    [msg, show] = useState(""),
    [busy, wait] = useState(false);
  const p = data.projects.find((p) => p.id === pid),
    team = owned.find((t) => t.id === tid);
  const count = data.issues.filter((i) => i.project === pid).length;
  async function share() {
    if (
      !window.confirm(
        "Share a copy of " +
          p.name +
          " and " +
          count +
          " issues with all members of " +
          team.name +
          "?",
      )
    )
      return;
    wait(true);
    try {
      await teamApi("share", { id: tid, project: pid, version: data.version });
      switchSpace(tid, "Projects");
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
        <small>TEAM COPY</small>
      </div>
      <p>
        Copies project details, GitHub links, issues, notes and reports.
        Attachments and assignments stay private. Future edits are separate.
      </p>
      {!owned.length ? (
        <p>Create a team below to start sharing.</p>
      ) : !data.projects.length ? (
        <a href="#app/Projects">Create a personal project first →</a>
      ) : (
        <div className="line5">
          <select
            aria-label="Personal project"
            value={pid}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Select project</option>
            {data.projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <ArrowRight />
          <select
            aria-label="Destination team"
            value={tid}
            onChange={(e) => target(e.target.value)}
          >
            <option value="">Select team</option>
            {owned.map((t) => (
              <option value={t.id} key={t.id}>
                {t.name} · {t.members.length} members
              </option>
            ))}
          </select>
          <button
            className="primary"
            disabled={!p || !team || busy}
            onClick={share}
          >
            Share copy {p ? "· " + count + " issues" : ""}
          </button>
        </div>
      )}
      {msg && <p role="alert">{msg}</p>}
    </section>
  );
}
export function emailDraft(email, team, code, origin) {
  const link = origin + "/#join/" + code;
  const body =
    "Join " +
    team +
    " on BugLens AI. Sign in with " +
    email +
    " and choose Join. This single-use link expires in 24 hours.\n\n" +
    link +
    "\n\nInvitation code: " +
    code;
  return {
    link,
    href:
      "mailto:" +
      encodeURIComponent(email).replace("%40", "@") +
      "?subject=" +
      encodeURIComponent("BugLens AI team invitation") +
      "&body=" +
      encodeURIComponent(body),
  };
}
export function Invite({ team, run, invite }) {
  const [email, edit] = useState("");
  const draft =
    invite?.email &&
    emailDraft(invite.email, team.name, invite.code, location.origin);
  return (
    <section className="share7">
      <div className="line5">
        <Mail />
        <h3>Invite by email</h3>
        <small>24 HOURS</small>
      </div>
      <p>
        Only the invited account can redeem this link. Preparing a new invite
        replaces the previous email link or invite code.
      </p>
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
          onClick={() => run("invite", email.trim())}
        >
          Prepare invitation
        </button>
      </div>
      {draft && (
        <>
          <p>
            Review and send to {invite.email} in your email app, or copy the
            link below.
          </p>
          <div className="line5">
            <input
              readOnly
              aria-label="Single-use link"
              onFocus={(e) => e.target.select()}
              value={draft.link}
            />
            <a href={draft.href} className="primary">
              Open email app ↗
            </a>
          </div>
        </>
      )}
    </section>
  );
}
