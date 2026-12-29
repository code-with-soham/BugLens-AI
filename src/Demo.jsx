import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  PlayCircle,
  Sparkles,
  CopyCheck,
  Columns3,
  ChartSpline,
  GraduationCap,
  Check,
  ChevronDown,
} from "lucide-react";
import {
  caseIds,
  people,
  seedDemo,
  loadDemo,
  changeDemo,
  candidates,
  demoKey,
} from "./demoData.js";
import { statuses, priorities } from "./model";
import { Report as DeveloperReport } from "./Triage";
import Replay from "./Report";
import { Charts } from "./Visuals";
import { metrics } from "./metrics";
import "./demo.css";

const tour = [
  [
    "Evidence",
    PlayCircle,
    "What actually happened?",
    "Review the symptom. Separate what you can observe from what you still need to verify.",
    "What can a screenshot prove?",
    "It can show a visible error. It cannot establish which request failed. In the full app, local analysis samples pixels and runs OCR. Gemini receives media only after consent.",
  ],
  [
    "AI triage",
    Sparkles,
    "Review the diagnosis",
    "Compare the hypothesis with the evidence. Apply the suggested priority if the impact justifies it.",
    "Why is the priority editable?",
    "The model has limited context about reach and severity. BugLens validates the response structure and leaves the final decision to a reviewer.",
  ],
  [
    "Duplicates",
    CopyCheck,
    "Compare similar bugs",
    "Compare the reproduction steps before linking a report. The checkout case has a matching candidate.",
    "Is a match score a probability?",
    "No. This demo uses local word overlap. Signed-in semantic search uses 768-dimensional Gemini embeddings and cosine similarity. Both approaches require human review.",
  ],
  [
    "Workflow",
    Columns3,
    "Hand off the issue",
    "Choose a teammate, add a verification note and change the status. Try Resolved to see the analytics update.",
    "How do concurrent edits work?",
    "The live server checks the prior workspace version in the database update. Stale edits receive HTTP 409. A server-sent event prompts other clients to refresh. This sandbox stays in one tab.",
  ],
  [
    "Analytics",
    ChartSpline,
    "Explain the impact",
    "Inspect the trends, change the period or select a priority to review the matching issues.",
    "Why keep backlog separate?",
    "A recent activity filter can hide older work. The active backlog covers every unresolved issue. The median uses issues whose latest resolution falls inside the period.",
  ],
];
export default function Demo() {
  const [data, set] = useState(loadDemo),
    [step, go] = useState(0),
    [id, choose] = useState(caseIds[0]),
    [guide, toggle] = useState(true),
    [msg, tell] = useState(""),
    [confirm, ask] = useState(false),
    [filter, limit] = useState(""),
    [days, span] = useState(14),
    [memory, volatile] = useState(false);
  useEffect(() => {
    try {
      sessionStorage.setItem(demoKey, JSON.stringify(data));
    } catch {
      volatile(true);
    }
  }, [data]);
  useEffect(() => {
    window.scrollTo(0, 0);
    tell("");
    ask(false);
  }, [step, id]);
  const item = data.issues.find((i) => i.id === id),
    project = data.projects.find((p) => p.id === item.project);
  const rows = candidates(data, item),
    m = metrics(data.issues, days);
  const [, , heading, description, question, answer] = tour[step];
  function save(target, values) {
    try {
      set(changeDemo(data, target, values));
      tell("BL-" + target + " updated in this demo.");
      return true;
    } catch (e) {
      tell(e.message);
      return false;
    }
  }
  function reset() {
    set(seedDemo());
    choose(caseIds[0]);
    go(0);
    toggle(true);
    ask(false);
    limit("");
    span(14);
    tell("Demo restored.");
  }
  function next() {
    if (step === 4) {
      choose(caseIds[(caseIds.indexOf(id) + 1) % caseIds.length]);
      go(0);
    } else go(step + 1);
  }
  return (
    <div className="desk demo7">
      <div className="demoWrap">
        <div className="demoTop">
          <a className="brand" href="#">
            <img src="/lens.svg" alt="" />
            BugLens <b>AI</b>
          </a>
          <small>INTERACTIVE DEMO</small>
          <button className="outline" onClick={() => ask(!confirm)}>
            <RotateCcw /> Reset
          </button>
          <a href="#app" className="primary">
            Workspace <ArrowRight />
          </a>
        </div>
        {confirm && (
          <div className="demoPrompt">
            <b>Clear edits in this demo only?</b>
            <button onClick={() => ask(false)}>Cancel</button>
            <button className="outline" onClick={reset}>
              Restore samples
            </button>
          </div>
        )}
        <div className="demoIntro">
          <div>
            <small>
              03 PROJECTS &nbsp; / &nbsp; 19 ISSUES &nbsp; / &nbsp; 03 SAMPLE AI
              REPORTS
            </small>
            <h2>Interview walkthrough</h2>
            <p>
              Sample data ·{" "}
              {memory ? "Edits last until reload" : "Edits stay in this tab"} ·
              No live AI calls
            </p>
          </div>
          <label>
            Choose a case
            <select
              value={id}
              onChange={(e) => {
                choose(e.target.value);
                go(0);
              }}
            >
              {caseIds.map((key) => (
                <option key={key} value={key}>
                  BL-{key} · {data.issues.find((i) => i.id === key).title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="demoSteps" aria-label="Walkthrough steps">
          {tour.map(([name, Icon], n) => (
            <button
              key={name}
              aria-current={step === n ? "step" : undefined}
              onClick={() => go(n)}
            >
              <Icon />
              {name}
            </button>
          ))}
        </div>
        <div className="demoStage" key={step + id}>
          <div className="demoHeading">
            <div>
              <small>
                {project.name} &nbsp; / &nbsp; BL-{item.id} &nbsp; / &nbsp; STEP{" "}
                {step + 1} OF 5
              </small>
              <h2>{heading}</h2>
              <p>{description}</p>
            </div>
            <div className="demoActions">
              {step > 0 && (
                <button
                  className="outline"
                  aria-label="Previous step"
                  onClick={() => go(step - 1)}
                >
                  <ArrowLeft />
                </button>
              )}
              <button className="primary" onClick={next}>
                {step === 4 ? "Next case" : tour[step + 1][0]} <ArrowRight />
              </button>
            </div>
          </div>
          <div className="demoTip">
            <button onClick={() => toggle(!guide)} aria-expanded={guide}>
              <GraduationCap /> {question}
              <ChevronDown />
            </button>
            {guide && <p>{answer}</p>}
          </div>
          {msg && (
            <div className="demoMsg" aria-live="polite">
              <Check />
              {msg}
            </div>
          )}
          {step === 0 &&
            (id === "21" ? (
              <Replay auto />
            ) : (
              <div className="studio">
                <section>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <div className="text6">
                    {id === "18"
                      ? "00:00   Sign in → 00:02   Login form disappears → 00:10   Screen still blank"
                      : "00:00   Order submitted → 00:30   Request timed out → Payment status unknown"}
                  </div>
                  <p>Sample observation · {item.report.uncertainty}</p>
                </section>
              </div>
            ))}
          {step === 1 && (
            <div className="studio triage6">
              <DeveloperReport
                item={item}
                project={project}
                save={(_, __, key, values) => save(key, values)}
              />
            </div>
          )}
          {step === 2 && (
            <div className="studio">
              <section>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <small>LOCAL WORD MATCHING · SAME PROJECT</small>
                {!rows.length && (
                  <p>
                    No related titles found here. Switch to the checkout case to
                    practise linking a duplicate.
                  </p>
                )}
                {rows.map(({ item: other, score }) => (
                  <div key={other.id} className="row5">
                    <small>{Math.round(score * 100)}% overlap</small>
                    <div>
                      <b>
                        BL-{other.id} · {other.title}
                      </b>
                      <p>{other.description || "No description supplied."}</p>
                    </div>
                    <button
                      className="outline"
                      onClick={() =>
                        save(id, {
                          duplicateOf:
                            item.duplicateOf === other.id ? "" : other.id,
                        })
                      }
                    >
                      {item.duplicateOf === other.id
                        ? "Unlink duplicate"
                        : "Link as duplicate"}
                    </button>
                  </div>
                ))}
              </section>
            </div>
          )}
          {step === 3 && (
            <div className="studio">
              <section>
                <h3>{item.title}</h3>
                <div className="demoFields">
                  {[
                    ["status", statuses],
                    ["priority", priorities],
                    ["assignee", ["", ...people]],
                  ].map(([name, options]) => (
                    <label key={name}>
                      {name}
                      <select
                        value={item[name]}
                        onChange={(e) => save(id, { [name]: e.target.value })}
                      >
                        {options.map((s) => (
                          <option key={s} value={s}>
                            {s || "Unassigned"}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {item.notes.map((n, i) => (
                  <div className="text6" key={i}>
                    {n.actor} · {n.body}
                  </div>
                ))}
                <form
                  className="line5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const note = e.target.elements.note.value.trim();
                    if (note && save(id, { note })) e.target.reset();
                  }}
                >
                  <input
                    placeholder="Add a verification note…"
                    aria-label="Verification note"
                    name="note"
                    required
                    maxLength={500}
                    pattern=".*[^ ].*"
                  />
                  <button className="primary">Add note</button>
                </form>
              </section>
              <section>
                <h3>Case history</h3>
                {data.activity
                  .filter((a) => a.issue === id)
                  .slice(0, 6)
                  .map((a) => (
                    <p key={a.version}>
                      {a.actor} {a.action} · {new Date(a.at).toLocaleString()}
                    </p>
                  ))}
              </section>
            </div>
          )}
          {step === 4 && (
            <div className="studio">
              <div className="metrics5">
                {[
                  ["Opened · " + days + " days", m.opened],
                  ["Resolved · " + days + " days", m.resolved],
                  ["Active now", m.active],
                  ["Overdue now", m.overdue.length],
                ].map(([k, v]) => (
                  <section key={k}>
                    <small>{k}</small>
                    <strong>{v}</strong>
                  </section>
                ))}
              </div>
              <Charts
                issues={data.issues}
                range={days}
                onRange={span}
                filter={limit}
              />
              <section>
                <div className="line5">
                  <h3>{filter || "All"} issues</h3>
                  {filter && (
                    <button onClick={() => limit("")}>Clear filter</button>
                  )}
                </div>
                {data.issues
                  .filter((i) => !filter || i.priority === filter)
                  .map((i) => (
                    <div className="row5" key={i.id}>
                      <small>BL-{i.id}</small>
                      <b>{i.title}</b>
                      <select
                        aria-label={"Status for BL-" + i.id}
                        value={i.status}
                        onChange={(e) => save(i.id, { status: e.target.value })}
                      >
                        {statuses.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ))}
              </section>
            </div>
          )}
          <div className="demoEnd">
            <a href="#example">Exit demo</a>
            <button className="outline" onClick={next}>
              {step === 4
                ? "Practise another case"
                : "Next · " + tour[step + 1][0]}{" "}
              <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
