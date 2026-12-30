import Walkthrough, { onboardingKey, tourStart, tourStep } from "./Walkthrough";
import Monitor from "./Monitor";
import { Radio } from "lucide-react";
import Discover from "./Discover";
import Capture from "./Capture";
import { ScanLine } from "lucide-react";
import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import {
  LayoutDashboard,
  Folders,
  Bug,
  Kanban,
  Menu,
  Search,
  Plus,
  CirclePlay,
  LogOut,
  ArrowRight,
  Settings2,
  CheckCircle2,
  Flame,
  CircleDot,
  FolderOpen,
  Download,
  House,
  PanelLeft,
  Clapperboard,
  X,
} from "lucide-react";
import { priorities, statuses } from "./model";
import { work } from "./store";
import { Orbit, Charts, hues } from "./Visuals";
import Editor, { Modal } from "./Editor";
import "./dashboard.css";
import "./phase5.css";
import { Bell, Users, GitBranch, ChartSpline } from "lucide-react";
import { Team, Inbox, useWorkspace } from "./Team";
import { LiveProjects } from "./Sharing";
import { liveProject, space, switchSpace } from "./teamApi";
import Triage from "./Triage";
import { Sparkles } from "lucide-react";
import Analytics from "./Analytics";
import GitHub from "./GitHub.jsx";

const routes = [
  ["Overview", LayoutDashboard],
  ["Analyze", ScanLine],
  ["Search", Search],
  ["Triage", Sparkles],
  ["Projects", Folders],
  ["Issues", Bug],
  ["Board", Kanban],
  ["Monitor", Radio],
  ["Analytics", ChartSpline],
  ["GitHub", GitBranch],
  ["Team", Users],
  ["Inbox", Bell],
];
const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
const order = ["#67b7ff", "#ffbd72", "#be95ff", "#5adbbe"];
export default function Dashboard({
  page,
  user,
  auth,
  logout,
  error: authError,
}) {
  const seenKey = onboardingKey(user);
  const [index, move] = useState(() =>
    tourStart(page, localStorage.getItem(seenKey)),
  );
  const [data, set] = useState(),
    [edit, open] = useState(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [drawer, toggle] = useState(false),
    [movie, watch] = useState(""),
    [search, query] = useState(""),
    [hits, results] = useState([]),
    [sort, arrange] = useState("Updated"),
    [toast, notify] = useState(""),
    [collapsed, collapse] = useState(false);
  const timer = useRef();
  const { list, team, admin, live } = useWorkspace(
    user,
    data?.version,
    !!edit || busy,
    set,
    warn,
    (message) => {
      notify(message);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => notify(""), 4200);
    },
    !!user && !!data?.projects.some((p) => p.sharedWith?.length),
  );
  const readKey =
    "bl-read-" +
    (user?.email || "guest") +
    "-" +
    (user ? space() + "/" + liveProject() : "");
  const [read, seen] = useState(() =>
    Number(localStorage.getItem(readKey) || 0),
  );
  const mark = () => {
    seen(data.version);
    localStorage.setItem(readKey, String(data.version));
  };
  const unread = data?.activity?.filter((a) => a.version > read).length || 0;
  const priorPage = useRef(page);
  useLayoutEffect(() => {
    if (page === priorPage.current) return;
    priorPage.current = page;
    move(page.startsWith("#app/Tour") ? tourStart(page, true) : null);
  }, [page]);
  const step =
    index === null ? null : tourStep(index, user, admin && !liveProject());
  const [, route = "Overview", scope = "", priority = "", status = ""] = page
    .replaceAll("%20", " ")
    .split("/");
  const tab = step?.tab || route,
    pid = step ? "" : scope;
  function finish(completed) {
    localStorage.setItem(seenKey, completed ? "done" : "skipped");
    move(null);
    const destination = completed
      ? data.projects.length
        ? "Analyze"
        : "Projects"
      : "Overview";
    if (page.startsWith("#app/Tour") || completed)
      location.replace(path(destination));
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => {
      const target =
        completed && data.projects.length
          ? ".desk .drop"
          : ".desk .toolbar .primary";
      document.querySelector(target)?.focus({ preventScroll: true });
    });
  }
  const path = (view, p = "", pr = "", s = "") =>
    "#app/" + view + "/" + p + "/" + pr + "/" + s;
  const goto = (...args) => {
    location.hash = path(...args);
  };
  useEffect(() => {
    work(user)
      .then(set)
      .catch((e) => warn(e.message));
  }, [user]);
  useEffect(() => {
    toggle(false);
    if (!step) window.scrollTo({ top: 0, behavior: "instant" });
  }, [page]);
  useEffect(() => {
    if (!search || !data) return;
    const worker = new Worker(new URL("./search.worker.js", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (e) => results(e.data);
    worker.postMessage({ ...data, query: search });
    return () => worker.terminate();
  }, [search, data]);
  function close() {
    if (!busy) {
      open(null);
      warn("");
    }
  }
  async function save(resource, method, id, values, finish = false) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const updated = await work(user, data, resource, method, id, values);
      set(updated);
      if (finish) open(null);
      if (resource === "projects" && method === "DELETE" && id === pid)
        goto("Projects");
      if (method === "POST" && tab !== "GitHub" && resource !== "triage") {
        query("");
        if (resource === "projects") {
          if (tab !== "Analyze") goto("Overview", updated.projects[0].id);
        } else goto("Issues", values.project);
      }
      notify(
        method === "DELETE"
          ? "Deleted"
          : method === "POST"
            ? resource === "triage"
              ? "Developer report ready"
              : "Created successfully"
            : "Changes saved",
      );
      clearTimeout(timer.current);
      timer.current = setTimeout(() => notify(""), 2100);
      return true;
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <div className="desk loading">
        {error || "Loading workspace…"}
        {user && space() && (
          <button onClick={() => switchSpace("")}>Back to personal</button>
        )}
        <a href="#">Home</a>
      </div>
    );
  const { projects, issues } = data;
  const project =
    tab === "Triage" ? undefined : projects.find((x) => x.id === pid);
  const color = project?.color || "#a888ff";
  const group = project ? issues.filter((i) => i.project === pid) : issues;
  const resolved = group.filter((i) => i.status === "Resolved").length;
  const active = group.length - resolved;
  const critical = group.filter((i) => i.priority === "Critical").length;
  const shown = group
    .filter(
      (i) =>
        (!priority || priority === i.priority) &&
        (!status ||
          status === i.status ||
          (status === "Unresolved" && i.status !== "Resolved")) &&
        (!search || hits.includes(i.id)),
    )
    .sort((a, b) =>
      tab === "Overview" && !search
        ? b.updated - a.updated
        : sort === "Priority"
          ? priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
          : sort === "Due date"
            ? (a.due || "z").localeCompare(b.due || "z")
            : b.updated - a.updated,
    );
  const isHome = tab === "Overview" && !search,
    board = tab === "Board",
    catalog = tab === "Projects" && !search;
  const projectEdit = (item) =>
    !admin
      ? warn("Ask the workspace owner to manage projects.")
      : open({ resource: "projects", item });
  const newIssue = (s = "Open") =>
    projects.length
      ? open({ resource: "issues", item: { project: project?.id, status: s } })
      : projectEdit();
  const issueEdit = (item) => open({ resource: "issues", item });
  function change(i, value) {
    if (i.status !== value) save("issues", "PATCH", i.id, { status: value });
  }
  function exportData() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify({ projects, issues }, null, 2)], {
        type: "application/json",
      }),
    );
    link.download = "buglens-export.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function row(i) {
    const p = projects.find((x) => x.id === i.project);
    const c = hues[priorities.indexOf(i.priority)];
    return (
      <div
        className="ticket"
        key={i.id}
        draggable={board}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
      >
        <button className="summary" onClick={() => issueEdit(i)}>
          <small>BL-{i.id}</small>
          <b>
            {i.title}
            {i.duplicateOf && (
              <small className="isDuplicate">
                Linked to BL-{i.duplicateOf}
              </small>
            )}
          </b>
        </button>
        <span className="projectname">
          <i style={{ background: p.color }} />
          {p.name}
        </span>
        <span className="importance" style={{ color: c }}>
          <i />
          {i.priority}
        </span>
        <select
          aria-label={"Status for " + i.title}
          value={i.status}
          style={{ color: order[statuses.indexOf(i.status)] }}
          disabled={busy}
          onChange={(e) => change(i, e.target.value)}
        >
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span className="owner" title={i.assignee || "Unassigned"}>
          {initials(i.assignee) || "–"}
        </span>
        <small
          className={
            i.due &&
            new Date(i.due + "T23:59:59") < new Date() &&
            i.status !== "Resolved"
              ? "danger"
              : ""
          }
        >
          {i.due || "—"}
        </small>
      </div>
    );
  }
  return (
    <div
      className={
        "desk " +
        (drawer || step?.target.startsWith("nav-") ? "opened " : "") +
        (collapsed ? "compact" : "") +
        (step ? " touring9" : "")
      }
      style={{ "--tint": color }}
    >
      {drawer && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside
        onKeyDown={(e) => {
          if (drawer && e.key === "Escape") {
            toggle(false);
            document.querySelector(".desk .mobile")?.focus();
          }
        }}
        onClick={(e) => {
          if (e.target.closest("a")) {
            toggle(false);
            query("");
          }
        }}
      >
        <a className="brand" href="#">
          <img src="/lens.svg" />
          BugLens <b>AI</b>
        </a>
        {user ? (
          <select
            className="space5"
            aria-label="Workspace"
            value={space()}
            onChange={(e) => switchSpace(e.target.value)}
          >
            <option value="">Personal</option>
            {list.map((t) => (
              <option value={t.id} key={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ) : (
          <small>Workspace</small>
        )}
        {routes.map(([name, Icon]) => (
          <a
            key={name}
            data-tour={"nav-" + name}
            className={
              tab === name && (!pid || tab === "Triage" || tab === "Monitor")
                ? "selected"
                : ""
            }
            href={path(name)}
          >
            <Icon />
            {name}
            {name === "Issues" && <small>{issues.length}</small>}
          </a>
        ))}
        <div className="flex">
          <small>Projects</small>
          <button
            style={{ display: admin && !liveProject() ? undefined : "none" }}
            aria-label="Add project"
            onClick={() => {
              toggle(false);
              projectEdit();
            }}
          >
            <Plus />
          </button>
        </div>
        <div className="sideprojects">
          {projects.map((p) => (
            <a
              key={p.id}
              href={path("Overview", p.id)}
              className={p.id === pid ? "selected" : ""}
            >
              <i style={{ background: p.color }} />
              {p.name}
            </a>
          ))}
        </div>
        <div className="base">
          <a href="#welcome">
            <CirclePlay /> Getting started
          </a>
          <a href="#demo">
            <CirclePlay /> Guided demo
          </a>
          <button onClick={() => watch("projects")}>
            <Clapperboard />
            Video guides
          </button>
          <button onClick={exportData}>
            <Download />
            Export JSON
          </button>
          <a href="#">
            <House />
            Home
          </a>
        </div>
        <div className="identity">
          <span className="owner">{initials(user?.name || "Guest")}</span>
          <div>
            {user?.name || "Guest workspace"}
            <small>{user ? "MongoDB" : "This browser only"}</small>
          </div>
          {user ? (
            <button aria-label="Sign out" onClick={logout}>
              <LogOut />
            </button>
          ) : auth ? (
            <a href="#login">Sign in</a>
          ) : null}
        </div>
      </aside>
      <div className="content">
        <div
          className="toolbar"
          data-mode={user ? "" : "Guest · Saved in this browser"}
        >
          <button
            aria-label="Toggle sidebar"
            className="desktop"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft />
          </button>
          <button
            aria-label="Open menu"
            aria-expanded={drawer}
            className="mobile"
            onClick={() => {
              toggle(true);
              requestAnimationFrame(() =>
                document.querySelector(".desk aside .brand")?.focus(),
              );
            }}
          >
            <Menu />
          </button>
          <span>
            {user
              ? team
                ? team.name + " · " + (edit || busy ? "Sync paused" : live)
                : "My workspace"
              : "Guest · This browser only"}
          </span>
          {![
            "Analyze",
            "Search",
            "Team",
            "GitHub",
            "Inbox",
            "Analytics",
            "Monitor",
            "Triage",
          ].includes(tab) && (
            <div className="lookup">
              <Search />
              <input
                aria-label="Search issues"
                placeholder="Search issues…"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
              {search && (
                <button aria-label="Clear search" onClick={() => query("")}>
                  <X />
                </button>
              )}
            </div>
          )}
          <a
            className="bell5"
            aria-label={"Notifications " + unread + " unread"}
            href={path("Inbox")}
          >
            <Bell />
            {!!unread && <small>{unread}</small>}
          </a>
          <button
            data-tour="new"
            disabled={!admin && !projects.length}
            style={{
              marginLeft: [
                "Analyze",
                "Search",
                "Team",
                "GitHub",
                "Inbox",
                "Analytics",
                "Monitor",
                "Triage",
              ].includes(tab)
                ? "auto"
                : undefined,
            }}
            className="primary"
            onClick={() =>
              (catalog && admin && !liveProject()) || !projects.length
                ? projectEdit()
                : newIssue()
            }
          >
            <Plus />
            {(catalog && admin && !liveProject()) || !projects.length
              ? "New project"
              : "New issue"}
          </button>
        </div>
        <div className="inside" key={tab === "Triage" ? tab : page}>
          {user && team && <LiveProjects team={team} tab={tab} />}
          {((error && !edit) || authError) && (
            <p role="alert">{error || authError}</p>
          )}
          {tab === "Team" ? (
            <Team {...{ pid, data, user, list, team, live }} />
          ) : tab === "Inbox" ? (
            <Inbox {...{ team, data, read, mark, issueEdit }} />
          ) : tab === "Triage" ? (
            <Triage
              {...{
                user,
                issues,
                projects,
                pid,
                save,
                busy,
                issueEdit,
                newIssue,
              }}
            />
          ) : tab === "Monitor" ? (
            <Monitor
              {...{
                projects,
                project,
                user,
                goto,
                save,
                busy,
                projectEdit,
                admin,
                issues,
                issueEdit,
              }}
            />
          ) : tab === "Analytics" ? (
            <Analytics {...{ projects, issues, issueEdit, goto }} />
          ) : tab === "GitHub" ? (
            <GitHub
              {...{
                user,
                touring: !!step,
                projects,
                issues,
                projectEdit,
                admin: admin && !liveProject(),
                save,
                busy,
                issueEdit,
              }}
            />
          ) : tab === "Search" ? (
            <Discover
              {...{ user, issues, projects, save, issueEdit, busy, pid }}
            />
          ) : tab === "Analyze" ? (
            <Capture
              touring={!!step}
              {...{ user, issues, projects, pid, save, busy }}
              newProject={() => projectEdit()}
            />
          ) : (
            <>
              <div className="heading">
                <div>
                  <small>
                    {project ? "Project workspace" : "Workspace"} / {tab}
                  </small>
                  <h2>
                    {search
                      ? "Search results"
                      : project
                        ? project.name
                        : isHome
                          ? "Dashboard"
                          : tab}
                  </h2>
                  {project && <span>{project.description}</span>}
                </div>
                {admin && !liveProject() && project && (
                  <button
                    className="outline"
                    onClick={() => projectEdit(project)}
                  >
                    <Settings2 />
                    Edit project
                  </button>
                )}
                {catalog && admin && !liveProject() && (
                  <a className="guide" href={path("GitHub")}>
                    <GitBranch />
                    Import from GitHub
                  </a>
                )}
                <a
                  data-tour="analyze"
                  className="guide"
                  href={path("Analyze", pid)}
                >
                  <ScanLine />
                  Analyze
                </a>
                <button
                  className="guide"
                  style={{ marginLeft: 0 }}
                  onClick={() =>
                    watch(catalog || isHome ? "projects" : "issues")
                  }
                >
                  <CirclePlay />
                  Quick guide
                </button>
                <Orbit color={color} />
              </div>
              {project && (
                <div className="tabs">
                  {["Overview", "Issues", "Board", "Search"].map((n) => (
                    <a
                      className={tab === n ? "active" : ""}
                      key={n}
                      href={path(n, pid)}
                    >
                      {n}
                    </a>
                  ))}
                </div>
              )}
              {isHome && (
                <>
                  <div className="stats">
                    {[
                      [
                        project ? "All issues" : "Projects",
                        project ? group.length : projects.length,
                        FolderOpen,
                        "#ac91ff",
                        () => goto(project ? "Issues" : "Projects", pid),
                      ],
                      [
                        "Unresolved",
                        active,
                        CircleDot,
                        "#72baff",
                        () => goto("Issues", pid, "", "Unresolved"),
                      ],
                      [
                        "Critical",
                        critical,
                        Flame,
                        "#ff819d",
                        () => goto("Issues", pid, "Critical"),
                      ],
                      [
                        "Resolved",
                        resolved,
                        CheckCircle2,
                        "#58dcb9",
                        () => goto("Issues", pid, "", "Resolved"),
                      ],
                    ].map(([name, n, Icon, tint, click]) => (
                      <button
                        key={name}
                        style={{ "--card": tint }}
                        onClick={click}
                      >
                        <span>
                          <Icon />
                        </span>
                        <div>
                          {name}
                          <b>{n}</b>
                        </div>
                        <ArrowRight />
                      </button>
                    ))}
                  </div>
                  <Charts
                    issues={group}
                    filter={(p) => goto("Issues", pid, p)}
                  />
                </>
              )}
              {catalog ? (
                <div className="catalog">
                  {projects.map((p) => {
                    const rows = issues.filter((i) => i.project === p.id),
                      done = rows.filter((i) => i.status === "Resolved").length;
                    return (
                      <section key={p.id} style={{ "--tint": p.color }}>
                        <div className="flex">
                          <FolderOpen />
                          <button
                            style={{
                              display:
                                admin && !liveProject() ? undefined : "none",
                            }}
                            aria-label={"Edit " + p.name}
                            onClick={() => projectEdit(p)}
                          >
                            <Settings2 />
                          </button>
                        </div>
                        <a href={path("Overview", p.id)}>
                          {p.name}
                          <ArrowRight />
                        </a>
                        <p>{p.description || "No description"}</p>
                        <progress value={done} max={rows.length || 1} />
                        <div className="flex">
                          <small>
                            {done} of {rows.length} resolved
                          </small>
                          {user && !space() && (
                            <a href={path("Team", p.id)}>
                              {p.sharedWith?.length ? "Live · Manage" : "Share"}
                            </a>
                          )}
                          <a href={path("Board", p.id)}>Board →</a>
                        </div>
                      </section>
                    );
                  })}
                  <button
                    style={{
                      display: admin && !liveProject() ? undefined : "none",
                    }}
                    className="outline"
                    onClick={() => {
                      toggle(false);
                      projectEdit();
                    }}
                  >
                    <Plus />
                    New project
                  </button>
                </div>
              ) : (
                <>
                  <section className={"records " + (board ? "board" : "")}>
                    <div className="flex filters">
                      <h3>
                        {isHome
                          ? "Recently updated"
                          : board
                            ? "Board"
                            : "Issues"}
                      </h3>
                      {isHome ? (
                        <a href={path("Issues", pid)}>
                          View all <ArrowRight />
                        </a>
                      ) : (
                        <>
                          <select
                            aria-label="Priority filter"
                            value={priority}
                            onChange={(e) =>
                              goto(
                                board ? "Board" : "Issues",
                                pid,
                                e.target.value,
                                status,
                              )
                            }
                          >
                            <option value="">All priorities</option>
                            {priorities.map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                          {!board && (
                            <select
                              aria-label="Status filter"
                              value={status}
                              onChange={(e) =>
                                goto("Issues", pid, priority, e.target.value)
                              }
                            >
                              <option value="">All statuses</option>
                              {["Unresolved", ...statuses].map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                            </select>
                          )}
                          <select
                            aria-label="Sort issues"
                            value={sort}
                            onChange={(e) => arrange(e.target.value)}
                          >
                            {["Updated", "Priority", "Due date"].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </>
                      )}
                    </div>
                    {board ? (
                      <div className="lanes">
                        {statuses.map((s, j) => {
                          const cards = shown.filter((i) => i.status === s);
                          return (
                            <div
                              key={s}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                const i = shown.find(
                                  (x) =>
                                    x.id ===
                                    e.dataTransfer.getData("text/plain"),
                                );
                                if (i) change(i, s);
                              }}
                            >
                              <div className="flex">
                                <i style={{ background: order[j] }} />
                                {s} · {cards.length}
                                <button
                                  aria-label={"Add to " + s}
                                  onClick={() => newIssue(s)}
                                >
                                  <Plus />
                                </button>
                              </div>
                              {cards.map(row)}
                            </div>
                          );
                        })}
                      </div>
                    ) : shown.length ? (
                      <>
                        <div className="ticket columns">
                          <span>Issue</span>
                          <span>Project</span>
                          <span>Priority</span>
                          <span>Status</span>
                          <span>Owner</span>
                          <span>Due date</span>
                        </div>
                        {(isHome ? shown.slice(0, 5) : shown).map(row)}
                      </>
                    ) : (
                      <div className="blank">
                        {group.length
                          ? "No issues match your filters."
                          : "Nothing to track yet."}
                        <button
                          onClick={() =>
                            group.length
                              ? (query(""), goto("Issues", pid))
                              : newIssue()
                          }
                        >
                          {group.length
                            ? "Clear filters"
                            : projects.length
                              ? "Create issue"
                              : "Create project"}
                        </button>
                      </div>
                    )}
                  </section>
                </>
              )}
            </>
          )}{" "}
        </div>
      </div>
      {edit && (
        <Editor
          onTriage={(id) => {
            close();
            goto("Triage", id);
          }}
          {...{
            team,
            admin,
            edit,
            issues,
            user,
            projects,
            save,
            close,
            busy,
            error,
          }}
        />
      )}
      {movie && (
        <Modal title="Video guides" close={() => watch("")}>
          <div className="tabs">
            {["projects", "issues"].map((m) => (
              <button
                className={movie === m ? "active" : ""}
                key={m}
                onClick={() => watch(m)}
              >
                {m === "projects" ? "Project setup" : "Issue workflow"}
              </button>
            ))}
          </div>
          <video
            aria-label={movie + " tutorial"}
            controls
            playsInline
            muted
            autoPlay={
              !window.matchMedia("(prefers-reduced-motion: reduce)").matches
            }
            key={movie}
            src={"/" + movie + ".webm"}
          />
        </Modal>
      )}
      {step && (
        <Walkthrough
          {...{ step, index, move, finish }}
          hasProjects={!!projects.length}
        />
      )}
      {toast && <div role="status">{toast}</div>}
    </div>
  );
}
