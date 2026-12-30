import { DraftCheck } from "./Discover";
import React, { useEffect, useState, useRef } from "react";
import {
  ScanLine,
  ImagePlus,
  Sparkles,
  Monitor,
  Cloud,
  Check,
  ArrowRight,
  FileVideo,
  RotateCcw,
  ShieldCheck,
  Copy,
} from "lucide-react";
import { priorities } from "./model";
import { api, upload } from "./Evidence";
import { inspect, localReport, sample } from "./vision";
import { types, maxBytes, clock } from "./formats";
import "./capture.css";

export default function Capture({
  user,
  projects,
  issues,
  pid,
  save,
  busy,
  newProject,
  touring,
}) {
  const [file, choose] = useState(),
    [url, preview] = useState(""),
    [info, setInfo] = useState(),
    [draft, update] = useState(),
    [progress, show] = useState(""),
    [error, warn] = useState(""),
    [mode, select] = useState("local"),
    [consent, agree] = useState(false),
    [gemini, enable] = useState(false),
    [retain, keep] = useState(false),
    [context, describe] = useState(""),
    [copied, copy] = useState(false),
    [cloud, link] = useState(""),
    [source, credit] = useState("");
  const input = useRef(),
    video = useRef(),
    project = useRef();
  const locked = !!progress || busy;
  useEffect(() => {
    if (user)
      api("capabilities")
        .then((c) => enable(c.gemini))
        .catch(() => {});
  }, [user]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    const paste = (e) => {
      if (!touring && !locked && e.clipboardData.files.length)
        pick(e.clipboardData.files[0]);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });
  async function pick(next) {
    if (locked || !next) return;
    describe("");
    if (cloud) api("discard", cloud, {}).catch(() => {});
    link("");
    agree(false);
    keep(false);
    warn("");
    update(null);
    choose(null);
    preview("");
    setInfo(null);
    if (!types.includes(next.type) || next.size > maxBytes || next.size < 16)
      return warn("Choose a supported screenshot or recording up to 12 MiB.");
    const src = URL.createObjectURL(next);
    show("Inspecting file…");
    try {
      const result = await inspect(src, next.type.startsWith("video"), show);
      setInfo(result);
      choose(next);
      preview(src);
    } catch (e) {
      URL.revokeObjectURL(src);
      warn(e.message);
    } finally {
      show("");
    }
  }
  async function remote() {
    if (cloud) return cloud;
    const id = await upload(file, show);
    link(id);
    return id;
  }
  async function analyze() {
    if (!file || locked) return;
    warn("");
    show("Preparing analysis…");
    try {
      if (mode === "local") {
        update(await localReport(info, context, show));
        credit("On-device vision");
      } else {
        const id = await remote();
        show("Gemini is reviewing the evidence…");
        update(await api("analyze", id, { consent, context }));
        credit("Gemini 3.1 Flash-Lite");
      }
    } catch (e) {
      warn(e.message);
    } finally {
      show("");
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (locked) return;
    warn("");
    try {
      const id = retain ? await remote() : null;
      const saved = await save("issues", "POST", "", {
        ...draft,
        project: project.current.value,
        attachment: id,
      });
      if (saved && !retain && cloud) api("discard", cloud, {}).catch(() => {});
    } catch (e) {
      warn(e.message);
    } finally {
      show("");
    }
  }
  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(
        [draft.title, draft.priority, draft.description].join("\n\n"),
      );
      copy(true);
      setTimeout(() => copy(false), 1800);
    } catch {
      warn("Clipboard unavailable. Select and copy the text manually.");
    }
  }
  return (
    <div className="capture">
      <div className="captureHead">
        <span>
          <ScanLine /> Visual analysis
        </span>
        <h2>Turn evidence into an issue</h2>
        <p>
          Inspect a screenshot or a short recording, then review the draft
          before saving.
        </p>
      </div>
      <div className="captureGrid">
        <section>
          <div className="flex">
            <h3>01 &nbsp; Evidence</h3>
            {file && (
              <button disabled={locked} onClick={() => input.current.click()}>
                <RotateCcw />
                Replace
              </button>
            )}
          </div>
          <input
            hidden
            type="file"
            accept={types.join(",")}
            ref={input}
            disabled={locked}
            onChange={(e) => {
              pick(e.target.files[0]);
              e.target.value = "";
            }}
          />
          {!file ? (
            <>
              <button
                disabled={locked}
                className="drop"
                onClick={() => input.current.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  pick(e.dataTransfer.files[0]);
                }}
              >
                <span>
                  <ImagePlus />
                </span>
                <b>Drop a screenshot or video</b>
                <span>Browse files or paste a screenshot</span>
                <small>
                  PNG, JPEG, WebP, MP4 or WebM
                  <br />
                  Up to 12 MiB · 60 seconds
                </small>
              </button>
              <div className="samples">
                <button
                  data-tour="sample"
                  className="tryfile"
                  disabled={locked}
                  onClick={async () => pick(await sample())}
                >
                  <ImagePlus />
                  Sample screenshot
                </button>
                <button
                  className="tryfile"
                  disabled={locked}
                  onClick={async () => {
                    try {
                      show("Opening sample…");
                      const r = await fetch("/payment.webm");
                      if (!r.ok) throw Error();
                      await pick(
                        new File([await r.blob()], "payment.webm", {
                          type: "video/webm",
                        }),
                      );
                    } catch {
                      warn("Unable to open the sample video.");
                    } finally {
                      show("");
                    }
                  }}
                >
                  <FileVideo />
                  Sample video
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="monitor">
                {info.duration ? (
                  <video controls playsInline ref={video} src={url} />
                ) : (
                  <img src={url} alt="Evidence preview" />
                )}
              </div>
              <div className="fileline">
                <FileVideo />
                {file.name}
                <small>
                  {info.w} × {info.h} · {(file.size / 1048576).toFixed(2)} MiB
                </small>
              </div>
              {info.duration > 0 && (
                <div className="frames">
                  {info.frames.map((f, i) => (
                    <button
                      key={i}
                      title={f.change + "% changed"}
                      onClick={() => {
                        video.current.pause();
                        video.current.currentTime = f.time;
                      }}
                    >
                      <canvas
                        width={112}
                        height={65}
                        ref={(el) => {
                          if (el)
                            el.getContext("2d").drawImage(
                              f.canvas,
                              0,
                              0,
                              112,
                              65,
                            );
                        }}
                      />
                      {clock(f.time)}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <label>
            What did you expect? <small>Optional</small>
            <textarea
              data-tour="context"
              maxLength={500}
              disabled={locked}
              placeholder="I expected checkout to open the payment page."
              value={context}
              onChange={(e) => {
                describe(e.target.value);
                agree(false);
              }}
            />
          </label>
          <div className="modes">
            <button
              disabled={locked}
              aria-pressed={mode === "local"}
              onClick={() => select("local")}
            >
              <Monitor />
              On device
            </button>
            <button
              disabled={locked || !gemini}
              aria-pressed={mode === "gemini"}
              onClick={() => select("gemini")}
            >
              <Sparkles />
              Gemini
            </button>
          </div>
          {mode === "local" ? (
            <p>
              English OCR and frame comparisons run in your browser.{" "}
              {!user ? (
                <a href="#login">Sign in for cloud storage.</a>
              ) : !gemini ? (
                "Gemini is not configured."
              ) : (
                ""
              )}
            </p>
          ) : (
            <label className="opt">
              <input
                type="checkbox"
                checked={consent}
                disabled={locked}
                onChange={(e) => agree(e.target.checked)}
              />
              I agree to upload this file to BugLens and send it with my notes
              to Google Gemini. Free-tier inputs may be used to improve Google
              products. I removed sensitive data.
            </label>
          )}
          <button
            disabled={locked || !file || (mode === "gemini" && !consent)}
            data-tour="generate"
            className="primary run"
            onClick={analyze}
          >
            <ScanLine />
            {progress || "Generate report"}
          </button>
          {error && <p role="alert">{error}</p>}
        </section>
        <section>
          <div className="flex">
            <h3 data-tour="draft">02 &nbsp; Report draft</h3>
            {draft && (
              <button onClick={copyDraft}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy"}
              </button>
            )}
          </div>
          {!draft ? (
            <div className={"waiting " + (progress ? "scanning" : "")}>
              <span>
                <ScanLine />
              </span>
              <b>{progress || "Your report will appear here"}</b>
              <p>
                Review the title, priority, observed behavior and verification
                steps.
              </p>
              <small>
                <ShieldCheck /> Nothing is filed automatically
              </small>
            </div>
          ) : (
            <form onSubmit={submit}>
              <small>{source} · Check all details</small>
              <label>
                Issue title
                <input
                  required
                  maxLength={110}
                  name="title"
                  value={draft.title}
                  onChange={(e) => update({ ...draft, title: e.target.value })}
                />
              </label>
              <div className="pair">
                <label>
                  Project
                  <select
                    name="project"
                    ref={project}
                    required
                    defaultValue={pid || projects[0]?.id}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Priority
                  <select
                    value={draft.priority}
                    onChange={(e) =>
                      update({ ...draft, priority: e.target.value })
                    }
                  >
                    {priorities.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Report
                <textarea
                  required
                  rows="11"
                  maxLength={2000}
                  name="description"
                  value={draft.description}
                  onChange={(e) =>
                    update({ ...draft, description: e.target.value })
                  }
                />
              </label>
              <DraftCheck key={source} {...{ issues, user }} item={draft} />
              {user ? (
                <label className="opt">
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={retain}
                    onChange={(e) => keep(e.target.checked)}
                  />
                  <Cloud />
                  Save original file with the issue
                </label>
              ) : (
                <p>Guest issues save text in this browser only.</p>
              )}
              {cloud && <p>Unattached cloud uploads expire after 24 hours.</p>}
              {projects.length ? (
                <button className="primary run" disabled={locked}>
                  Create issue <ArrowRight />
                </button>
              ) : (
                <button
                  type="button"
                  className="primary run"
                  onClick={newProject}
                >
                  Create a project first
                </button>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
