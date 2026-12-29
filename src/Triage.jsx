import React, { useState } from "react";
import {
  Sparkles,
  Download,
  Copy,
  ScanSearch,
  Wrench,
  ListChecks,
  FlaskConical,
  ArrowUpRight,
} from "lucide-react";
import { handoff, sample } from "./handoff";
import { priorities } from "./model";
import { hues } from "./Visuals";
import "./triage.css";

function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function Report({ item, project, save, busy, demo = false }) {
  const r = item.report;
  const [msg, show] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(handoff(item, project));
      show("Report copied");
    } catch {
      show("Clipboard unavailable. Download the text report instead.");
    }
  }
  return (
    <div className="report6">
      <section>
        <div className="line5">
          <h3>{demo ? "Sample developer report" : "Developer report"}</h3>
          {!demo && (
            <>
              <button className="outline" onClick={copy}>
                <Copy /> Copy
              </button>
              <button
                className="primary"
                onClick={() =>
                  download("BL-" + item.id, handoff(item, project))
                }
              >
                <Download /> Download
              </button>
            </>
          )}
        </div>
        {msg && <p aria-live="polite">{msg}</p>}
        <p>
          {demo
            ? "Illustrative example · No AI request made"
            : r.model +
              " · " +
              new Date(r.at).toLocaleString() +
              " · Verify before acting"}
        </p>
        <strong>{r.summary}</strong>
      </section>
      <div className="split5">
        <section>
          <h3>
            <FlaskConical /> Root cause hypothesis
          </h3>
          <p>{r.hypothesis}</p>
          <small>Supporting evidence</small>
          <p>{r.evidence}</p>
          <small>What remains unknown</small>
          <p>{r.uncertainty}</p>
        </section>
        <section>
          <h3>
            <Sparkles /> Priority prediction
          </h3>
          <div className="rank6">
            <span>{item.priority}</span> →{" "}
            <b style={{ color: hues[priorities.indexOf(r.priority)] }}>
              {r.priority}
            </b>
          </div>
          <p>{r.rationale}</p>
          {!demo &&
            (item.priority === r.priority ? (
              <small>Current priority matches the recommendation</small>
            ) : (
              <button
                disabled={busy}
                className="outline"
                onClick={() =>
                  save("issues", "PATCH", item.id, { priority: r.priority })
                }
              >
                Apply {r.priority} priority
              </button>
            ))}
        </section>
      </div>
      {[
        [ScanSearch, "Investigation", r.investigation],
        [Wrench, "Suggested fixes", r.fixes],
        [ListChecks, "Regression tests", r.tests],
      ].map(([Icon, label, items]) => (
        <section key={label}>
          <h3>
            <Icon />
            {label}
          </h3>
          <ol>
            {items.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
function Review({ user, item, project, busy, save, issueEdit }) {
  const [approved, consent] = useState(false);
  return (
    <>
      <section className="source6">
        <div className="line5">
          <h3>{item.title}</h3>
          <button
            className="outline"
            disabled={busy}
            onClick={() => issueEdit(item)}
          >
            Edit issue <ArrowUpRight />
          </button>
        </div>
        <p>
          {project.name} · BL-{item.id} · {item.status} · {item.priority}
        </p>
        <div className="text6">
          {item.description ||
            "Only the title is available. Add symptoms and reproduction steps for a stronger diagnosis."}
        </div>
        {!user ? (
          <a className="primary" href="#login">
            Sign in to run Gemini
          </a>
        ) : item.report ? (
          <small>
            Saved in this workspace. Changing the title, description or project
            clears this report.
          </small>
        ) : (
          <>
            <label className="consent6">
              <input
                type="checkbox"
                checked={approved}
                disabled={busy}
                onChange={(e) => consent(e.target.checked)}
              />
              Send the saved title and description above to Gemini and save the
              report in this workspace. Remove secrets and personal data first.
            </label>
            <div className="line5">
              <button
                className="primary"
                disabled={!approved || busy}
                onClick={() =>
                  save("triage", "POST", item.id, { consent: true })
                }
              >
                <Sparkles />
                {busy ? "Analyzing…" : "Generate developer report"}
              </button>
              <small>
                10 attempts per account per UTC day · Provider limits apply
              </small>
            </div>
            {busy && (
              <div
                className="scan6"
                role="progressbar"
                aria-label="Analyzing issue"
              />
            )}
          </>
        )}
      </section>
      {item.report && <Report {...{ item, project, save, busy }} />}
    </>
  );
}
export default function Triage({
  user,
  issues,
  projects,
  pid,
  save,
  busy,
  issueEdit,
  newIssue,
}) {
  const [project, filter] = useState(""),
    [pending, only] = useState(false);
  const activeProject = projects.some((p) => p.id === project) ? project : "";
  const group = issues.filter(
    (i) => !activeProject || i.project === activeProject,
  );
  const ready = group.filter((i) => i.report);
  const rows = pending ? group.filter((i) => !i.report) : group;
  const item = rows.find((i) => i.id === pid) || rows[0];
  const find = (i) => projects.find((p) => p.id === i.project);
  function exportAll() {
    download(
      "BugLens-reports",
      ready
        .map((i) => handoff(i, find(i)))
        .join("\n\n————————————————————————\n\n"),
    );
  }
  return (
    <div className="studio triage6">
      <div className="hero5">
        <Sparkles />
        <div>
          <small>GEMINI / ENGINEERING</small>
          <h2>AI triage</h2>
          <p>
            Investigate a bug, review its priority and prepare a developer
            handoff.
          </p>
        </div>
        <div
          className="score6"
          style={{ "--part": (100 * ready.length) / (group.length || 1) + "%" }}
        >
          <b>
            {ready.length}/{group.length}
          </b>{" "}
          reports ready
        </div>
      </div>
      <div className="line5">
        <select
          aria-label="Filter reports by project"
          disabled={busy}
          value={activeProject}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          disabled={busy}
          aria-label="Select issue for triage"
          value={item?.id || ""}
          onChange={(e) => {
            location.hash = "app/Triage/" + e.target.value;
          }}
        >
          {!item && <option value="">No matching issues</option>}
          {rows.map((i) => (
            <option key={i.id} value={i.id}>
              {i.report ? "✓ " : ""}BL-{i.id} · {i.title}
            </option>
          ))}
        </select>
        <button
          className="outline"
          disabled={busy}
          aria-pressed={pending}
          onClick={() => only(!pending)}
        >
          {pending ? "Show all" : "Needs report"} ·{" "}
          {pending ? group.length : group.length - ready.length}
        </button>
        {!!ready.length && (
          <button className="outline" onClick={exportAll}>
            <Download /> Export {ready.length}{" "}
            {ready.length === 1 ? "report" : "reports"}
          </button>
        )}
      </div>
      {item ? (
        <Review
          key={JSON.stringify([
            item.id,
            item.title,
            item.description,
            item.project,
          ])}
          {...{
            user,
            item,
            project: find(item),
            save: async (...args) => {
              const ok = await save(...args);
              if (
                ok &&
                args[0] === "triage" &&
                location.hash.startsWith("#app/Triage")
              ) {
                only(false);
                location.hash = "app/Triage/" + item.id;
              }
              return ok;
            },
            busy,
            issueEdit,
          }}
        />
      ) : (
        <section>
          {pending
            ? "No issues awaiting analysis."
            : "Create an issue to begin."}{" "}
          <button className="outline" onClick={() => newIssue()}>
            New issue
          </button>
        </section>
      )}
      {!user && <Report item={sample} demo />}
    </div>
  );
}
