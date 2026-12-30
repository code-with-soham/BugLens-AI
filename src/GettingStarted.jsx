import React, { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  MousePointer2,
  Play,
  Pause,
  RotateCcw,
  ImagePlus,
  ScanLine,
  Check,
  FolderPlus,
  Kanban,
  Radio,
  Bug,
  FileVideo,
  ChartSpline,
} from "lucide-react";
import "./getting-started.css";
import { onboardingKey } from "./Walkthrough";

function useMotion() {
  const [reduce, set] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => set(media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  return reduce;
}

const demos = [
  [
    "projects",
    "Create a project",
    "Open Projects, choose New project and name the app you’re testing. A GitHub repository is optional.",
    "Projects",
  ],
  [
    "issues",
    "Track a bug",
    "Use New issue to record a problem, choose its project and priority, then move the issue across the board as work progresses.",
    "Issues",
  ],
];
export function Workflow() {
  const [index, choose] = useState(0),
    reduce = useMotion();
  const [clip, title, copy, page] = demos[index];
  const video = useRef(),
    diagram = useRef();
  useEffect(() => {
    const el = diagram.current;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("flowing9");
          watcher.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (reduce) {
      node.pause();
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.5) {
          node.play().catch(() => {});
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [clip, reduce]);
  return (
    <section id="how" className="flow9">
      <div className="eyebrow9">How it works</div>
      <h2>From first signal to a fix</h2>
      <div ref={diagram} className="pipeline9">
        <div>
          {[
            [ImagePlus, "Screenshot"],
            [FileVideo, "Recording"],
            [Radio, "Browser error"],
          ].map(([Icon, text]) => (
            <span key={text}>
              <Icon />
              {text}
            </span>
          ))}
        </div>
        <svg
          aria-hidden="true"
          className="wires9"
          viewBox="0 0 130 162"
          preserveAspectRatio="none"
        >
          {[22, 81, 140].map((y) => (
            <path key={y} d={"M0 " + y + " C70 " + y + " 60 81 130 81"} />
          ))}
        </svg>
        <div className="hub9">
          <img src="/lens.svg" alt="" />
          BugLens AI
        </div>
        <div className="output9">
          <ArrowRight />
        </div>
        <div className="destination9">
          <b>
            <Kanban /> Issue board
          </b>
          <div>
            {["Open", "In progress", "In review", "Resolved"].map((x) => (
              <div key={x}>
                {x}
                <span />
                <span />
              </div>
            ))}
          </div>
        </div>
      </div>
      <p>
        Analyze screenshots and recordings, or connect a site in Monitor to
        group browser errors. You decide which reports become issues.
      </p>
      <div className="movies9">
        <div>
          <div className="eyebrow9">Video guides</div>
          <div className="switch9">
            {demos.map(([id, , , name], i) => (
              <button
                key={id}
                aria-pressed={index === i}
                onClick={() => {
                  choose(i);
                  fail(false);
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <h3>{title}</h3>
          <p>{copy}</p>
          <a href={"#app/" + page}>
            Open {page}
            <ArrowRight />
          </a>
        </div>
        {!failed ? (
          <video
            ref={video}
            key={clip}
            aria-label={title + " · silent walkthrough"}
            src={"/" + clip + ".webm"}
            muted
            playsInline
            controls
            preload="metadata"
            onError={() => fail(true)}
          />
        ) : (
          <p>Video unavailable. Follow the steps in the written guide.</p>
        )}
      </div>
    </section>
  );
}

const beats = [
  [
    "Choose evidence",
    "In Analyze, select Sample screenshot or choose your own file.",
  ],
  [
    "Add context",
    "In What did you expect?, describe what should have happened.",
  ],
  [
    "Generate a draft",
    "Choose On device, then Generate report. Review the suggested title and description.",
  ],
  [
    "Review and save",
    "Choose a project, adjust the priority and click Create issue. Find it again in Issues.",
  ],
];
const expectation = "I expected the payment to go through.";
export default function Welcome({ user, accounts }) {
  const reduce = useMotion();
  const stage = useRef();
  const [visible, show] = useState(false);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => show(entry.intersectionRatio >= 0.35),
      { threshold: [0, 0.35] },
    );
    watcher.observe(stage.current);
    return () => watcher.disconnect();
  }, []);
  const [frame, seek] = useState(reduce ? 120 : 0),
    [playing, play] = useState(!reduce);
  const step = Math.min(3, Math.floor(frame / 30));
  useEffect(() => {
    if (reduce) {
      play(false);
      seek(120);
    }
  }, [reduce]);
  useEffect(() => {
    if (!playing || !visible) return;
    if (frame === 120) {
      play(false);
      return;
    }
    const timer = setTimeout(() => seek(frame + 1), 90);
    return () => clearTimeout(timer);
  }, [frame, playing, visible]);
  useEffect(() => {
    document.querySelector(".welcome9 h1")?.focus({ preventScroll: true });
  }, []);
  const done = frame === 120;
  const [revealed, reveal] = useState(reduce);
  const cards = useRef();
  useEffect(() => {
    if (revealed) return;
    if (done || !playing) {
      reveal(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) reveal(true);
      },
      { threshold: 0.12 },
    );
    observer.observe(cards.current);
    return () => observer.disconnect();
  }, [done, playing, revealed]);
  const Control = done ? RotateCcw : playing ? Pause : Play;
  return (
    <div className="welcome9">
      <div className="eyebrow9">Getting started</div>
      <h1 tabIndex={-1}>
        Welcome to{" "}
        <span>
          BugLens <em>AI</em>
        </span>
      </h1>
      <p>
        Give your team a clear record of what broke, how to reproduce it and
        who’s fixing it. Start with a project for the app you’re testing.
      </p>
      <div className="actions9">
        <a className="primary" href="#app/Tour">
          Take the guided tour <ArrowRight />
        </a>
        <a
          href="#app/Overview"
          onClick={() => localStorage.setItem(onboardingKey(user), "skipped")}
        >
          Skip for now
        </a>
      </div>
      <div className="entry9">
        {user ? (
          "Signed in · Your workspace syncs online."
        ) : (
          <>
            Try sample projects as a guest. Changes stay in this browser.{" "}
            {accounts && (
              <a href="#signup">
                Create an account for online storage <ArrowRight />
              </a>
            )}
          </>
        )}
      </div>
      <div className="lesson9">
        <div className="script9">
          <div className="eyebrow9">Your first report</div>
          {beats.map(([name, text], i) => (
            <button
              key={name}
              aria-pressed={i === step}
              onClick={() => {
                play(false);
                seek(i * 30 + 29);
              }}
            >
              <b>0{i + 1}</b>
              <span>
                {name}
                <small>{text}</small>
              </span>
            </button>
          ))}
        </div>
        <div ref={stage} className="stage9">
          <div className="screen9" aria-hidden="true" data-scene={step}>
            <div className="mockbar9">
              <ScanLine /> Analyze <small>Example</small>
            </div>
            <div className="mockbody9">
              {step < 3 ? (
                <>
                  <div className="fake9">
                    <ImagePlus /> Sample screenshot {frame > 11 && <Check />}
                  </div>
                  <div className="receipt9">
                    {frame > 11 ? (
                      <>
                        <b>ORBIT / Checkout</b>
                        <span>Payment failed. Please try again.</span>
                      </>
                    ) : (
                      <>Choose a screenshot or video</>
                    )}
                  </div>
                  <b>What did you expect?</b>
                  <div className="typing9">
                    {expectation.slice(
                      0,
                      Math.max(0, Math.floor((frame - 32) * 1.65)),
                    )}
                    {step === 1 && !reduce && <span>▏</span>}
                  </div>
                  <div className="mockrow9">
                    <span>On device</span>
                    <b>Generate report</b>
                  </div>
                </>
              ) : (
                <>
                  <strong>Report draft</strong>
                  <div className="typing9">
                    {frame < 99 ? (
                      <mark>Payment failed</mark>
                    ) : (
                      <>Payment fails at checkout</>
                    )}
                  </div>
                  <div className="mockrow9">
                    <span>Storefront</span>
                    <span>High</span>
                  </div>
                  <div className="typing9">
                    <b>Observed</b>
                    <br />
                    Payment failed. Please try again.
                    <br />
                    <b>Expected</b>
                    <br />
                    {expectation}
                  </div>
                  <div className="mockrow9">
                    <b>{frame >= 116 ? "✓ Issue created" : "Create issue"}</b>
                  </div>
                </>
              )}
            </div>
            <MousePointer2
              className="cursor9"
              style={{
                left:
                  frame < 10
                    ? "72%"
                    : step === 0
                      ? "43%"
                      : step === 1
                        ? "32%"
                        : frame < 71
                          ? "29%"
                          : step === 2
                            ? "79%"
                            : frame < 102
                              ? "76%"
                              : "42%",
                top:
                  frame < 10
                    ? "50%"
                    : step === 0
                      ? "19%"
                      : step === 1
                        ? "66%"
                        : frame < 90
                          ? "87%"
                          : frame < 102
                            ? "40%"
                            : "87%",
              }}
            />
          </div>
          <div className="transport9">
            {!reduce && (
              <button
                aria-label={
                  done
                    ? "Replay example"
                    : playing
                      ? "Pause example"
                      : "Play example"
                }
                onClick={() => {
                  if (done) seek(0);
                  play(done || !playing);
                }}
              >
                <Control />
              </button>
            )}
            <progress value={frame} max="120" aria-label="Example playback" />
            <span>Step {step + 1} of 4</span>
          </div>
        </div>
      </div>
      <div className="chapter9">
        <strong>Jump to a chapter</strong>
        <span>17 steps · No changes to your projects</span>
      </div>
      <div
        ref={cards}
        className="cards9"
        onFocus={() => reveal(true)}
        data-revealed={revealed}
      >
        {[
          [
            FolderPlus,
            "Set up",
            "Choose a workspace and create your first project.",
            "setup",
          ],
          [
            Bug,
            "Report a bug",
            "Choose evidence, review a draft and save an issue.",
            "report",
          ],
          [
            ChartSpline,
            "Explore tools",
            "Find duplicates, collaborate and track browser errors.",
            "tools",
          ],
        ].map(([Icon, title, copy, route]) => (
          <a key={title} href={"#app/Tour/" + route}>
            <Icon />
            <strong>
              {title} <ArrowRight />
            </strong>
            <span>{copy}</span>
          </a>
        ))}
      </div>
      <p>
        Want to practice first? Try three sample cases in a separate demo
        workspace.
      </p>
      <div className="actions9">
        <a href="#demo">
          Try the guided demo <ArrowRight />
        </a>
      </div>
    </div>
  );
}
