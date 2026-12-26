import React from "react";
export default function Waves() {
  return (
    <svg
      aria-hidden="true"
      className="waves"
      viewBox="0 0 1440 700"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="line">
          <stop stopColor="#9162ff" />
          <stop offset=".5" stopColor="#cdbaff" />
          <stop offset="1" stopColor="#7854ff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 180 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 337) % 1440}
          cy={(i * i * 73) % 650}
          r={i % 8 === 0 ? 1.3 : 0.65}
          fill="#c5bbff"
          opacity={0.16 + (i % 7) * 0.09}
        />
      ))}
      {[0, 1].map((side) => (
        <g key={side} transform={side ? "translate(1440 -25) scale(-1 1)" : ""}>
          {Array.from({ length: 80 }, (_, i) => (
            <path
              key={i}
              fill="none"
              stroke="url(#line)"
              strokeWidth=".85"
              opacity={0.1 + 0.5 * Math.pow(Math.sin(i / 14), 4)}
              d={`M-5 ${265 + i * 4} C190 ${290 + i * 1.3} 260 ${650 - i * 2.4} 770 ${545 + i * 2}`}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
