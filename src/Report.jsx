import React, { useState, useEffect } from "react";
import {
  Play,
  Pause,
  Copy,
  Check,
  MousePointer2,
  FileVideo,
  Sparkles,
  Signal,
  RotateCcw,
  ChevronRight,
} from "lucide-react";

const title = "Checkout button is unresponsive";
const steps = [
  "Add the Aurora wallpaper pack to the cart.",
  "Open the order summary.",
  "Click “Checkout” and wait for the payment page.",
];
const observed =
  "The button briefly changes color, but the order summary stays open.";
const expected = "The payment page should open.";
export default function Report({ auto = false }) {
  const start =
    auto &&
    typeof window !== "undefined" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [time, tick] = useState(start ? 0 : 5),
    [playing, play] = useState(start),
    [copied, copy] = useState("");
  useEffect(() => {
    if (!playing) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pause = () => {
      if (motion.matches) play(false);
    };
    motion.addEventListener("change", pause);
    const id = setInterval(() => tick((t) => Math.min(8, t + 0.1)), 100);
    return () => {
      clearInterval(id);
      motion.removeEventListener("change", pause);
    };
  }, [playing]);
  useEffect(() => {
    if (time >= 8) {
      if (
        auto &&
        playing &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        tick(0);
      else play(false);
    }
  }, [time]);
  async function share() {
    try {
      await navigator.clipboard.writeText(
        [title, "High priority", ...steps, observed, expected].join("\n"),
      );
      copy("Copied");
    } catch {
      copy("Select text manually");
    }
    setTimeout(() => copy(""), 2200);
  }
  const Icon = playing ? Pause : time >= 8 ? RotateCcw : Play;
  return (
    <div className="rim" id="example">
      <article>
        <div className="bar">
          <span className="dots">● ● ●</span>
          <span>
            BugLens AI <ChevronRight /> <strong>Sample report</strong>
          </span>
          <button onClick={share}>
            {copied ? <Check /> : <Copy />}
            {copied || "Copy report"}
          </button>
        </div>
        <div className="panes">
          <div className="record">
            <div className="label">
              <FileVideo />
              checkout-flow.mp4 <small>00:08</small>
            </div>
            <div className="scene">
              <div className="cart">
                <strong>Order summary</strong>
                <div className="product">
                  <i />
                  Aurora Pack <b>$24</b>
                </div>
                <div
                  className={
                    "buy " +
                    (time >= 4 ? "marked " : "") +
                    (time >= 4 && time < 4.5 ? "clicked" : "")
                  }
                >
                  Checkout
                </div>
                <MousePointer2
                  className="pointer"
                  style={{
                    transform:
                      "translate(" +
                      Math.min(time / 4, 1) * 90 +
                      "px," +
                      Math.min(time / 4, 1) * 80 +
                      "px)",
                  }}
                />
              </div>
            </div>
            <div className="player">
              <button
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => {
                  if (time >= 8) tick(0);
                  play(!playing);
                }}
              >
                <Icon />
              </button>
              <input
                aria-label="Recording position"
                type="range"
                min="0"
                max="8"
                step=".1"
                value={time}
                onChange={(e) => tick(+e.target.value)}
              />
              00:0{Math.floor(time)}
            </div>
          </div>
          <div className="details">
            <div className="label">
              <Sparkles /> AI analysis <small>Example</small>
            </div>
            <h3>{title}</h3>
            <div className="chips">
              <span>
                <Signal /> High
              </span>
              <span>Functional</span>
              <button
                onClick={() => {
                  tick(4);
                  play(false);
                }}
              >
                ▶ 00:04
              </button>
            </div>
            <h4>Steps to reproduce</h4>
            <ol>
              {steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <h4>Observed</h4>
            {observed}
            <h4>Expected</h4>
            {expected}
          </div>
        </div>
      </article>
    </div>
  );
}
