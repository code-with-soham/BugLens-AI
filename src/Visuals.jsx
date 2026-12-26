import React, { useState, useEffect, useRef } from "react";
import { priorities } from "./model";
export const hues = ["#ff738d", "#ffac6e", "#a389ff", "#52cfcc"];
export function Orbit({ color }) {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas.getContext("2d");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let frame,
      last = -100;
    function draw(t) {
      if (!reduce.matches) frame = requestAnimationFrame(draw);
      if (t - last < 40) return;
      last = t;
      ctx.clearRect(0, 0, 640, 300);
      ctx.fillStyle = color;
      for (let i = 0; i < 155; i++) {
        const a = (i * 2 * Math.PI) / 155;
        for (let j = 0; j < 34; j++) {
          const b = (j * 2 * Math.PI) / 34 + a * 2 + t * 0.00065;
          const R = 106 + 43 * Math.cos(b) + 12 * Math.cos(3 * a + t * 0.0009);
          const x = R * Math.cos(a),
            y = R * Math.sin(a),
            z = 53 * Math.sin(b);
          const h = y * 0.56 - z * 0.83,
            depth = y * 0.83 + z * 0.56;
          const scale = 520 / (520 - depth);
          ctx.globalAlpha = Math.max(0.13, 0.52 + depth * 0.003);
          ctx.fillStyle = j % 8 === 0 ? "#fff" : color;
          ctx.beginPath();
          ctx.arc(
            347 + scale * (x * 0.84 - h * 0.55),
            153 + scale * (x * 0.55 + h * 0.84),
            1.56 * scale,
            0,
            7,
          );
          ctx.fill();
        }
      }
    }
    draw(0);
    return () => cancelAnimationFrame(frame);
  }, [color]);
  return <canvas width="640" height="300" ref={ref} aria-hidden="true" />;
}
export function Charts({ issues, filter, range, onRange }) {
  const [localDays, setDays] = useState(14);
  const days = range ?? localDays,
    span = onRange ?? setDays;
  const dates = Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - days + i + 1);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const series = ["created", "closed"].map((key) =>
    dates.map(
      (d, i) =>
        issues.filter(
          (x) => x[key] >= +d && x[key] < (+dates[i + 1] || Infinity),
        ).length,
    ),
  );
  const max = Math.max(2, ...series.flat());
  const x = (i) => (i * 560) / (days - 1),
    y = (n) => 135 - (n * 125) / max;
  let end = 0;
  const slices = priorities.map((p, i) => {
    const start = end;
    const count = issues.filter((it) => it.priority === p).length;
    end += (count / (issues.length || 1)) * 100;
    return { p, count, part: hues[i] + " " + start + "% " + end + "%" };
  });
  return (
    <div className="charts">
      <section>
        <div className="flex">
          <h3>Issue activity</h3>
          <select
            aria-label="Period"
            value={days}
            onChange={(e) => span(+e.target.value)}
          >
            {[7, 14, 30].map((n) => (
              <option value={n} key={n}>
                Last {n} days
              </option>
            ))}
          </select>
        </div>
        <div className="legend">
          <i />
          Created
          <i />
          Resolved
        </div>
        <svg
          className="graph"
          viewBox="-22 0 590 165"
          role="img"
          aria-label="Daily issues created and resolved"
        >
          {Array.from(new Set([0, Math.round(max / 2), max])).map((n) => (
            <g key={n}>
              <path
                d={`M0 ${y(n)}H560`}
                stroke="#ffffff18"
                strokeDasharray="4 4"
              />
              <text x="-20" y={y(n) + 4}>
                {n}
              </text>
            </g>
          ))}
          {series.map((values, k) => {
            const c = k ? "#53dcc0" : "#a786ff";
            const path = values
              .map((v, i) =>
                i === 0
                  ? "M0 " + y(v)
                  : `C${x(i - 0.5)} ${y(values[i - 1])} ${x(i - 0.5)} ${y(v)} ${x(i)} ${y(v)}`,
              )
              .join(" ");
            return (
              <g key={k}>
                <defs>
                  <linearGradient id={"fade" + k} x2="0" y2="1">
                    <stop stopColor={c} stopOpacity=".26" />
                    <stop offset="1" stopColor={c} stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path d={path + "L560 135H0Z"} fill={"url(#fade" + k + ")"} />
                <path
                  className="stroke"
                  d={path}
                  fill="none"
                  stroke={c}
                  strokeWidth="2.7"
                />
              </g>
            );
          })}
          {dates.map((d, i) => (
            <g key={i}>
              {i % Math.ceil(days / 7) === 0 && (
                <text
                  x={x(i)}
                  y="160"
                  textAnchor={i === days - 1 ? "end" : "start"}
                >
                  {d.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </text>
              )}
              <rect
                x={x(i) - 280 / (days - 1)}
                width={560 / (days - 1)}
                height="136"
                fill="transparent"
              >
                <title>
                  {d.toDateString() +
                    " · " +
                    series[0][i] +
                    " created · " +
                    series[1][i] +
                    " resolved"}
                </title>
              </rect>
            </g>
          ))}
        </svg>
      </section>
      <section>
        <h3>By priority</h3>
        <div className="distribution">
          <div
            className="donut"
            style={{
              background: issues.length
                ? "conic-gradient(" + slices.map((s) => s.part).join(",") + ")"
                : "#353342",
            }}
          >
            <b>
              {issues.length}
              <small>Issues</small>
            </b>
          </div>
          <div>
            {slices.map(({ p, count }, i) => (
              <button key={p} onClick={() => filter(p)}>
                <i style={{ background: hues[i] }} />
                {p}
                <b>{count}</b>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
