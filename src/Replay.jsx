import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  SkipForward,
  MousePointer2,
  ShieldCheck,
  ArrowDown,
  ArrowUp,
  History,
  Link2,
  AlertTriangle,
  SquareMousePointer,
  Film,
} from "lucide-react";
import "./replay.css";

const samples = [
  [
    [34, "down", 0],
    [27, "click", 4],
    [20, "button", 6],
    [10, "down", 0],
    [3, "button", 8],
  ],
  [
    [29, "history", 0],
    [20, "up", 0],
    [12, "link", 2],
    [4, "button", 3],
  ],
  [
    [25, "link", 3],
    [15, "down", 0],
    [8, "click", 5],
    [2, "button", 9],
  ],
];
const names = {
  button: ["Button activated", SquareMousePointer],
  click: ["Page click", MousePointer2],
  link: ["Link activated", Link2],
  history: ["History changed", History],
  down: ["Scrolled down", ArrowDown],
  up: ["Scrolled up", ArrowUp],
  fault: ["Error captured", AlertTriangle],
};
const zones = [
  "No position",
  "Upper left",
  "Upper center",
  "Upper right",
  "Middle left",
  "Center",
  "Middle right",
  "Lower left",
  "Lower center",
  "Lower right",
];
const stamp = (ms) => (ms ? "−" + (ms / 1000).toFixed(2) + "s" : "0.00s");

export function ReplaySetup({ enabled, pending, change }) {
  return (
    <div className="setupD">
      <div className="line5">
        <ShieldCheck />
        <h3>Private session replay</h3>
        <button
          className="outline"
          disabled={pending}
          onClick={() => {
            if (
              !enabled ||
              confirm(
                "Disable replay and erase all saved action timelines for this project? Error groups and reports will remain.",
              )
            )
              change(!enabled);
          }}
        >
          {enabled ? "Disable & erase replays" : "Enable replay"}
        </button>
      </div>
      <p>
        Owner only · Latest consenting trace per error group · Expires after 24
        hours. Up to 24 actions from the 30 seconds before a failure. No page
        images, input values or user IDs.
      </p>
      {enabled && (
        <>
          <strong>
            Replace the script above, then connect your consent controls
          </strong>
          <p>
            On each page, call the first line only after the visitor opts in.
            Call the second on withdrawal. The install script alone does not
            start recording.
          </p>
          <pre>
            {
              "BugLens.setReplayConsent(true)   // after opt-in\nBugLens.setReplayConsent(false)  // on withdrawal"
            }
          </pre>
          <p>
            Exclude private areas with <code>data-buglens-private</code>. For
            sensitive pages, leave consent off. Turning replay off here erases
            traces and blocks storage. Update the site script to stop local
            buffering.
          </p>
        </>
      )}
    </div>
  );
}

export default function Replay({ group, guest, enabled, pin }) {
  const sample = guest || group.sample;
  // Keep a playing sequence stable while new occurrences arrive over SSE.
  const [held, hold] = useState(null);
  const trace = held || group.replay;
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!trace) return;
    const id = setTimeout(
      () => {
        hold(null);
        refresh((n) => n + 1);
      },
      Math.max(0, Date.parse(trace.expires) - Date.now()),
    );
    return () => clearTimeout(id);
  }, [trace?.expires]);
  if (!sample && (!trace || Date.parse(trace.expires) <= Date.now()))
    return (
      <section className="replayD" tabIndex={-1}>
        <div className="line5">
          <Film />
          <h3>Session replay</h3>
        </div>
        <p>
          {enabled
            ? "No recent actions for this group. A timeline appears when a consenting visitor encounters an error after interacting with the page."
            : "Replay is off. Open Setup to enable privacy-safe action timelines for this website."}
        </p>
      </section>
    );
  const actions = sample
    ? samples[
        group.kind === "rejection" ? 1 : group.type === "ReferenceError" ? 2 : 0
      ]
    : trace.actions;
  return (
    <Player
      key={trace?.at || "sample"}
      {...{ actions, group, sample, trace }}
      latest={trace?.at !== group.replay?.at ? () => hold(null) : null}
      pin={() => {
        pin();
        if (trace) hold(trace);
      }}
    />
  );
}
function Player({ actions, group, pin, sample, trace, latest }) {
  const events = [...actions, [0, "fault", 0]];
  const duration = Math.min(30000, actions[0][0] * 250 + 750);
  const [position, seek] = useState(0),
    [playing, play] = useState(false),
    [rate, speed] = useState(1),
    [manual, setManual] = useState(null);
  const list = useRef();
  const current =
    manual ?? events.findLastIndex(([age]) => duration - age * 250 <= position);
  const [, type, zone] = events[current] || [0, "start", 0];
  const [label, Icon] = names[type] || ["Replay ready", Play];
  const end = position === duration && current === events.length - 1;
  const Control = playing ? Pause : end ? RotateCcw : Play;
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const delta = (now - last) * rate;
      seek((p) => Math.min(duration, p + delta));
      last = now;
    }, 50);
    function pause() {
      if (document.hidden) play(false);
    }
    document.addEventListener("visibilitychange", pause);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [playing, rate, duration]);
  useEffect(() => {
    if (end) play(false);
  }, [end]);
  useEffect(() => {
    const container = list.current,
      active = container.children[current];
    if (active)
      container.scrollTop =
        active.offsetTop - container.clientHeight / 2 + active.offsetHeight / 2;
    else container.scrollTop = 0;
  }, [current]);
  function jump(i) {
    pin();
    play(false);
    setManual(i);
    seek(duration - events[i][0] * 250);
  }
  return (
    <section className="replayD" tabIndex={-1} aria-label="Session replay">
      <div className="line5">
        <Film />
        <h3>Session replay</h3>
        <span className="pillD">
          <ShieldCheck />
          {sample ? "Simulated actions" : "Private · Owner only"}
        </span>
      </div>
      <p>
        {sample
          ? "Sample sequence"
          : "Recorded occurrence · " + new Date(trace.at).toLocaleString()}{" "}
        · {actions.length} actions · {group.source}:{group.line} ·{" "}
        {group.release}
      </p>
      {latest && (
        <button className="outline" onClick={latest}>
          New replay available · Load latest
        </button>
      )}
      <div className="stageD">
        <div className="canvasD">
          <div className="frameD" data-type={type}>
            <div className="chromeD">
              <span>● ● ●</span>
              <span>Abstract view</span>
            </div>
            <div className="gridD">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className={zone === i + 1 ? "litD" : ""}>
                  {zone === i + 1 && <MousePointer2 key={current} />}
                </span>
              ))}
            </div>
            {!zone && (
              <div key={current} className="symbolD">
                <Icon />
              </div>
            )}
          </div>
          <div className="captionD">
            <Icon />
            <b>{type === "fault" ? group.type : label}</b>
            <span>{type === "fault" ? group.category : zones[zone]}</span>
          </div>
        </div>
        <div ref={list} className="eventsD" aria-label="Actions before error">
          {events.map(([t, k, z], i) => {
            const [name, Mark] = names[k];
            return (
              <button
                key={i}
                aria-current={current === i ? "step" : undefined}
                onClick={() => jump(i)}
              >
                <Mark />
                <span>
                  {name}
                  <small>{k === "fault" ? group.type : zones[z]}</small>
                </span>
                <time>{stamp(t * 250)}</time>
              </button>
            );
          })}
        </div>
      </div>
      <div className="trackD">
        <div aria-hidden="true">
          {events.map(([a], i) => (
            <span
              key={i}
              style={{ left: 100 - (100 * a * 250) / duration + "%" }}
            />
          ))}
        </div>
        <input
          type="range"
          aria-label="Replay position"
          aria-valuetext={stamp(duration - position) + " before error"}
          min={0}
          max={duration}
          step={1}
          value={Math.round(position)}
          onChange={(e) => {
            pin();
            play(false);
            setManual(null);
            seek(Number(e.target.value));
          }}
        />
      </div>
      <div className="controlsD">
        <button
          aria-label="Previous action"
          disabled={current <= 0}
          onClick={() => jump(current - 1)}
        >
          <SkipBack />
        </button>
        <button
          className="primary"
          aria-label={
            playing ? "Pause replay" : end ? "Restart replay" : "Play replay"
          }
          onClick={() => {
            pin();
            if (end) seek(0);
            setManual(null);
            play(!playing);
          }}
        >
          <Control />
        </button>
        <button
          aria-label="Next action"
          disabled={end}
          onClick={() => jump(current + 1)}
        >
          <SkipForward />
        </button>
        <time>{stamp(duration - position)}</time>
        <select
          aria-label="Playback speed"
          value={rate}
          onChange={(e) => {
            pin();
            speed(Number(e.target.value));
          }}
        >
          {[0.5, 1, 2, 4].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </div>
      <small>
        Time relative to the error · Approximate screen regions only. Actions
        are reconstructed without page contents.{" "}
        {sample
          ? ""
          : "Expires " + new Date(trace.expires).toLocaleString() + "."}
      </small>
    </section>
  );
}
