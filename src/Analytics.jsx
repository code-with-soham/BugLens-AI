import React, { useState } from "react";
import { ChartSpline, Download } from "lucide-react";
import { metrics, csv } from "./metrics";
import { Charts } from "./Visuals";
function bars(title, rows, total) {
  return (
    <section>
      <h3>{title}</h3>
      {!total ? (
        <p>No active issues</p>
      ) : (
        rows.map(([name, count]) => (
          <div className="measure" key={name}>
            <span>{name}</span>
            <div>
              <div style={{ width: (100 * count) / total + "%" }} />
            </div>
            <b>{count}</b>
          </div>
        ))
      )}
    </section>
  );
}
export default function Analytics({ projects, issues, issueEdit, goto }) {
  const [pid, pick] = useState(""),
    [days, span] = useState(14);
  const items = issues.filter((i) => !pid || i.project === pid);
  const m = metrics(items, days);
  function download() {
    const a = document.createElement("a");
    const rows = [
      [
        "Issue",
        "Project",
        "Title",
        "Assignee",
        "Priority",
        "Status",
        "Due",
        "Created",
        "Resolved",
      ],
      ...items.map((i) => [
        "BL-" + i.id,
        projects.find((p) => p.id === i.project)?.name,
        i.title,
        i.assignee,
        i.priority,
        i.status,
        i.due,
        new Date(i.created).toISOString(),
        i.closed ? new Date(i.closed).toISOString() : "",
      ]),
    ];
    a.href = URL.createObjectURL(
      new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "buglens-issues.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="studio">
      <div className="hero5">
        <ChartSpline />
        <div>
          <small>ANALYTICS / DELIVERY</small>
          <h2>Issue health</h2>
          <p>
            Last {days} days · Based on BugLens creation and latest resolution
            dates
          </p>
        </div>
        <select
          aria-label="Analytics project"
          value={pid}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="outline" onClick={download}>
          <Download /> All issues CSV
        </button>
      </div>
      <div className="metrics5">
        {[
          ["Opened", m.opened],
          ["Resolved", m.resolved],
          [
            "Median resolution",
            m.median === null ? "—" : m.median.toFixed(1) + " h",
          ],
          ["Overdue now", m.overdue.length],
        ].map(([label, n]) => (
          <section key={label}>
            <small>{label}</small>
            <strong>{n}</strong>
          </section>
        ))}
      </div>
      <Charts
        issues={items}
        filter={(p) => goto("Issues", pid, p)}
        range={days}
        onRange={span}
      />
      <h3>Current backlog · {m.active} active</h3>
      <div className="split5">
        {bars(
          "Age of open work",
          ["Under 2 days", "2–6 days", "7–29 days", "30+ days"].map((n, i) => [
            n,
            m.ages[i],
          ]),
          m.active,
        )}
        {bars("Workload by assignee", m.people, m.active)}
      </div>
      <section>
        <h3>Past due</h3>
        {!m.overdue.length && <p>No overdue issues.</p>}
        {m.overdue
          .sort((a, b) => a.due.localeCompare(b.due))
          .map((i) => (
            <div className="row5" key={i.id}>
              <small className="danger">{i.due}</small>
              <b>{i.title}</b>
              <button className="outline" onClick={() => issueEdit(i)}>
                BL-{i.id} ↗
              </button>
            </div>
          ))}
      </section>
    </div>
  );
}
