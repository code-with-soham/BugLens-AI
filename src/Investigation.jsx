import React, { useState } from "react";
import {
  Sparkles,
  Copy,
  Download,
  Code2,
  ArrowUpRight,
  FlaskConical,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { impacts, localReport, incidentText } from "./incidents";
import "./investigation.css";

export default function Investigation({
  group: g,
  guest,
  admin,
  pending,
  update,
  error,
  pin,
  file,
  busy,
}) {
  const saved = g.report;
  const [impact, select] = useState(saved?.snapshot.impact || impacts[0]),
    [approved, approve] = useState(false),
    [notice, notify] = useState(""),
    [sending, send] = useState(false);
  const report = saved || localReport(g, impact);
  const text = incidentText(g.fingerprint, report);
  const stale = saved && saved.snapshot.hits !== g.hits;
  const canRun = !saved || stale || saved.snapshot.impact !== impact;
  async function run() {
    pin();
    notify("");
    send(true);
    try {
      if (
        await update("investigate", {
          fingerprint: g.fingerprint,
          impact,
          consent: approved,
        })
      ) {
        approve(false);
        notify("Gemini report saved.");
      }
    } finally {
      send(false);
    }
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "BugLens-" + g.fingerprint + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <section
      tabIndex={-1}
      className="investigate8"
      aria-label="Incident investigation"
    >
      <div className="line5">
        <Sparkles />
        <h3>Incident investigation</h3>
        <span className={"severity8 " + report.severity}>
          {report.severity} severity
        </span>
      </div>
      <p className="meta8">
        {guest || g.sample ? "Sample · " : ""}
        {report.model} · {g.source}:{g.line}:{g.column} · {g.release} ·{" "}
        {report.snapshot.hits} events · Impact {report.snapshot.impact}{" "}
        {report.at && " · " + new Date(report.at).toLocaleString()}
      </p>
      {stale && (
        <p className="stale8">
          This report covers {saved.snapshot.hits} of {g.hits} events.{" "}
          {admin
            ? "Update it to include new occurrences."
            : "Ask the owner to update it."}
        </p>
      )}
      <strong>{report.summary}</strong>
      <p>{report.rationale}</p>
      <div className="split5">
        <div className="finding8">
          <h4>
            <ScanSearch /> Possible root cause
          </h4>
          <p>{report.hypothesis}</p>
          <b>How to verify</b>
          <p>{report.check}</p>
        </div>
        <div className="finding8">
          <h4>
            <Code2 /> Suggested fix
          </h4>
          <p>{report.fix}</p>
          <pre>{report.code}</pre>
          <small>
            Illustrative JavaScript. Review against your source before use.
          </small>
        </div>
      </div>
      <h4>
        <ShieldCheck /> Regression test
      </h4>
      <p>{report.test}</p>
      <div className="line5">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              notify("Report copied.");
            } catch {
              notify(
                "Clipboard unavailable. Download the text report instead.",
              );
            }
          }}
        >
          <Copy /> Copy report
        </button>
        <button onClick={download}>
          <Download /> Download report
        </button>
        {file && (
          <button
            className="outline"
            disabled={busy || pending}
            onClick={() => file(report)}
          >
            Create {report.severity} priority issue <ArrowUpRight />
          </button>
        )}
      </div>
      <div className="review8">
        {guest || admin ? (
          <>
            <div className="line5">
              <label>
                Observed impact{" "}
                <select
                  value={impact}
                  disabled={pending}
                  onChange={(e) => {
                    pin();
                    select(e.target.value);
                    approve(false);
                    notify("");
                  }}
                >
                  {impacts.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {guest ? (
                <a href="#login">
                  <FlaskConical /> Sign in for Gemini
                </a>
              ) : !canRun ? (
                <strong>Saved · Up to date</strong>
              ) : null}
            </div>
            {guest ? (
              <p>
                Preview uses local rules. Change impact to see how severity
                responds. No data leaves this preview.
              </p>
            ) : canRun ? (
              <>
                <p>
                  {saved
                    ? "The saved assessment stays visible until you update it. "
                    : "Local rules provide an initial assessment. "}
                  Gemini receives the category, error type, kind, filename,
                  position, release, environment, counts, timestamps, sample
                  flag and selected impact. No source code or raw error
                  messages. Project members can read the saved report.
                </p>
                <label className="approve8">
                  <input
                    type="checkbox"
                    checked={approved}
                    disabled={pending}
                    onChange={(e) => {
                      pin();
                      approve(e.target.checked);
                    }}
                  />
                  I reviewed these details and agree to send them to Gemini.
                  Free-tier inputs may be used to improve Google products.
                </label>
                <div className="line5">
                  <button
                    className="primary"
                    disabled={!approved || pending}
                    onClick={run}
                  >
                    <Sparkles />
                    {sending
                      ? "Investigating…"
                      : saved
                        ? "Update with Gemini"
                        : "Investigate with Gemini"}
                  </button>
                  <small>Up to 10 attempts daily, shared with Triage.</small>
                </div>
              </>
            ) : (
              <p>
                New occurrences or a change in impact enable a fresh
                investigation.
              </p>
            )}
          </>
        ) : (
          <p>Only the project owner can send incident details to Gemini.</p>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && <span role="status">{notice}</span>}
      </div>
    </section>
  );
}
