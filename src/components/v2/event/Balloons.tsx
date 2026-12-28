import React from "react";

/* x and y in %, size in px: kept to the edges so they never sit behind text */
const SPOTS = [[2, 14, 74], [7, 46, 30], [3, 78, 44], [94, 10, 40], [97, 38, 78], [93, 70, 28], [50, 4, 26]];

/** The white balloons from the New Year ad, drawn so they stay sharp at any size. */
export default function Balloons() {
  return (
    <div className="ev-balloons" aria-hidden>
      {SPOTS.map(([x, y, s], i) => (
        <svg key={i} viewBox="0 0 40 80" width={s} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -1.7}s` }}>
          <defs>
            <radialGradient id={`ev-b${i}`} cx="35%" cy="30%" r="75%">
              <stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#d9dbe6" /><stop offset="1" stopColor="#8b90ab" />
            </radialGradient>
          </defs>
          <path d="M20 45q-4 10 0 18t-1 16" fill="none" stroke="#b9bed4" strokeWidth=".8" />
          <path d="M20 1C9 1 2 10 2 21c0 11 9 20 16 23l-2 3h8l-2-3c7-3 16-12 16-23C38 10 31 1 20 1Z" fill={`url(#ev-b${i})`} />
        </svg>
      ))}
    </div>
  );
}
