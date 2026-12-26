import React, { useEffect, useState } from "react";
import { liveProject, teamApi, space, headers, switchSpace } from "./teamApi";
import { Share, Invite } from "./Sharing";
import { work } from "./store";
import { Users, Bell } from "lucide-react";

export function useWorkspace(user, version, paused, set, warn, notify, shared) {
  const [list, update] = useState([]),
    [live, status] = useState("Connecting");
  const id = user ? space() : "";
  useEffect(() => {
    let active = true;
    if (user)
      teamApi()
        .then((rows) => {
          if (active) update(rows);
        })
        .catch((e) => {
          if (active) warn(e.message);
        });
    return () => {
      active = false;
    };
  }, [user, id, version]);
  useEffect(() => {
    if ((!id && !shared) || version === undefined || paused) return;
    let timer,
      controller,
      stopped = false;
    async function connect() {
      if (document.hidden || stopped) return;
      const c = (controller = new AbortController());
      let delay = 900;
      try {
        const r = await fetch("/api?resource=stream&version=" + version, {
          headers: headers(),
          signal: c.signal,
        });
        if (c.signal.aborted) return;
        if ([401, 403].includes(r.status)) {
          switchSpace(liveProject() ? id : "");
          return;
        }
        if (!r.ok) throw Error();
        status("Live");
        const reader = r.body.getReader(),
          decoder = new TextDecoder();
        let text = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          if (text.includes("data:")) {
            if (text.includes('"version":-1')) {
              switchSpace(liveProject() ? id : "");
              return;
            }
            await reader.cancel();
            const latest = await work(user);
            if (c.signal.aborted) return;
            if (latest.version !== version) {
              set(latest);
              if (
                liveProject() &&
                !latest.activity?.some((a) => a.version === latest.version)
              )
                return;
              const me = list.find((t) => t.id === id)?.me;
              const a =
                latest.activity?.find(
                  (a) => me && a.version > version && a.recipient === me,
                ) || latest.activity?.[0];
              notify(
                me && a?.version > version && a.recipient === me
                  ? "Assigned to you · " + a.title
                  : a?.version === latest.version
                    ? a.actor + " " + a.action + " · " + a.title
                    : "Team membership changed",
              );
              return;
            }
            break;
          }
        }
      } catch {
        if (c.signal.aborted) return;
        status("Reconnecting");
        delay = 6000;
        try {
          const latest = await work(user);
          if (!c.signal.aborted && latest.version !== version) set(latest);
        } catch {}
      }
      if (!c.signal.aborted) timer = setTimeout(connect, delay);
    }
    function visibility() {
      clearTimeout(timer);
      controller?.abort();
      connect();
    }
    document.addEventListener("visibilitychange", visibility);
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [id, user, version, paused, list, shared]);
  return {
    list,
    team: list.find((t) => t.id === id),
    admin: !id || !!list.find((t) => t.id === id)?.admin,
    live,
  };
}
export function Team({ user, list, team, live, data, pid }) {
  const [name, rename] = useState(""),
    [code, enter] = useState(() =>
      typeof sessionStorage !== "undefined"
        ? sessionStorage.getItem("bl-invite") || ""
        : "",
    ),
    [invite, show] = useState(""),
    [msg, report] = useState(""),
    [pending, wait] = useState(false);
  async function run(op, target) {
    if (
      ["leave", "delete", "remove"].includes(op) &&
      !window.confirm("Confirm " + op + " in " + team.name + "?")
    )
      return;
    wait(true);
    report("");
    try {
      const r = await teamApi(
        op,
        op === "invite" || op === "email"
          ? { id: team.id, email: target }
          : op === "join"
            ? { code }
            : { name, id: team?.id, target },
      );
      if (op === "join") sessionStorage.removeItem("bl-invite");
      if (op === "email") {
        show("");
        report("Invitation accepted for delivery to " + target);
      } else if (op === "invite") show({ ...r, email: target });
      else if (op === "revoke") {
        show("");
        report("Invite revoked.");
      } else if (op === "remove") location.reload();
      else switchSpace(r.id);
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="studio">
      <div className="hero5">
        <Users />
        <div>
          <small>WORKSPACE / PEOPLE</small>
          <h2>{team?.name || "Team spaces"}</h2>
          <p>
            {team
              ? live +
                " · Members can edit issues, add evidence and comment. Owners manage projects and deletions."
              : "Create a shared space. Your personal projects stay private."}
          </p>
        </div>
      </div>
      {!user ? (
        <section>
          <a href="#login" className="primary">
            Sign in to collaborate
          </a>
        </section>
      ) : (
        <>
          {msg && (
            <p
              role={msg.startsWith("Invitation accepted") ? "status" : "alert"}
            >
              {msg}
            </p>
          )}
          <fieldset disabled={pending}>
            {!space() && data && <Share {...{ data, list, pid }} />}
            {team?.admin && <Invite {...{ team, run }} />}
            <div className="split5">
              <section>
                <h3>Create workspace</h3>
                <div className="line5">
                  <input
                    placeholder="Team name"
                    aria-label="Team name"
                    maxLength={50}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                  <button
                    className="primary"
                    disabled={!name.trim()}
                    onClick={() => run("create")}
                  >
                    Create
                  </button>
                </div>
              </section>
              <section>
                <h3>Join a team</h3>
                <div className="line5">
                  <input
                    aria-label="Invite code"
                    placeholder="Single-use invite code"
                    value={code}
                    onChange={(e) => enter(e.target.value)}
                  />
                  <button
                    className="outline"
                    disabled={!code.trim()}
                    onClick={() => run("join")}
                  >
                    Join
                  </button>
                </div>
              </section>
            </div>
            {team && (
              <section>
                <div className="line5">
                  <h3>Members · {team.members.length}/20</h3>
                  {team.admin ? (
                    <>
                      <button className="primary" onClick={() => run("invite")}>
                        New invite
                      </button>
                      <button className="outline" onClick={() => run("revoke")}>
                        Revoke invite
                      </button>
                    </>
                  ) : (
                    <button className="outline" onClick={() => run("leave")}>
                      Leave team
                    </button>
                  )}
                </div>
                {team.admin && (
                  <p>
                    One active code per team. Share privately. A new code
                    replaces the last and expires in 24 hours.
                  </p>
                )}
                {invite && !invite.email && (
                  <input
                    aria-label="New invite code"
                    readOnly
                    onFocus={(e) => e.target.select()}
                    value={invite.code}
                  />
                )}
                {team.members.map((m) => (
                  <div className="row5" key={m.key}>
                    <span className="owner">{m.name.slice(0, 2)}</span>
                    <b>{m.name}</b>
                    <small>{m.key === team.owner ? "Owner" : "Editor"}</small>
                    {team.admin && m.key !== team.owner && (
                      <button
                        className="danger"
                        onClick={() => run("remove", m.key)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                {team.admin && team.members.length === 1 && (
                  <button className="danger" onClick={() => run("delete")}>
                    Delete empty workspace
                  </button>
                )}
              </section>
            )}
            <section>
              <h3>Your workspaces</h3>
              {[{ id: "", name: "Personal" }, ...list].map((t) => (
                <div className="row5" key={t.id}>
                  <b>{t.name}</b>
                  {space() === t.id ? (
                    <small>Current</small>
                  ) : (
                    <button
                      className="outline"
                      onClick={() => switchSpace(t.id)}
                    >
                      Switch
                    </button>
                  )}
                </div>
              ))}
            </section>
          </fieldset>
        </>
      )}
    </div>
  );
}
export function Inbox({ team, data, read, mark, issueEdit }) {
  const [mine, filter] = useState(false);
  const events = (data.activity || []).filter(
    (a) => !mine || a.recipient === team?.me,
  );
  return (
    <div className="studio">
      <div className="hero5">
        <Bell />
        <div>
          <small>WORKSPACE / INBOX</small>
          <h2>Notifications</h2>
          <p>Latest 100 changes · Read status saved on this device</p>
        </div>
        <button className="outline" onClick={mark}>
          Mark all read
        </button>
      </div>
      <section>
        {team && (
          <button
            className={mine ? "mine7" : "outline"}
            aria-pressed={mine}
            onClick={() => filter(!mine)}
          >
            {mine ? "Show all activity" : "Assigned to me"}
          </button>
        )}
        {!events.length && (
          <p>New project and issue activity will appear here.</p>
        )}
        {events.map((a) => {
          const item = data.issues.find((i) => i.id === a.issue);
          return (
            <div className="row5" key={a.version}>
              <i
                style={{ background: a.version > read ? "#b08aff" : "#39384c" }}
              />
              <div>
                <small>
                  {team && a.recipient === team.me && (
                    <span className="mine7">Assigned to you</span>
                  )}
                  {a.actor} {a.action} · {new Date(a.at).toLocaleString()}
                </small>
                <br />
                <strong>{a.title}</strong>
              </div>
              {item && (
                <button className="outline" onClick={() => issueEdit(item)}>
                  BL-{item.id} ↗
                </button>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
