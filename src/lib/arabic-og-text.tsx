import React from "react";
import { layoutArabicForOg, type OgWeight } from "./arabic-reshape";

/**
 * One line (or more, when it is long) of Arabic or mixed text inside a `next/og` image.
 * Give the parent a fixed width when the text mixes in Latin or digits: a shrink-to-fit
 * parent comes out a hair too narrow and drops the last word to a second line.
 */
export function ArabicOgText({ text, size, weight = 400 }: { text: string; size: number; weight?: OgWeight }) {
  const space = Math.round(size * 0.13);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row-reverse",
        flexWrap: "wrap",
        justifyContent: "center",
        flexGrow: 1,
        maxWidth: "100%",
        fontSize: size,
        fontWeight: weight,
      }}
    >
      {layoutArabicForOg(text, weight).map((segments, w) => (
        <div key={w} style={{ display: "flex", maxWidth: "100%", margin: `0 ${space}px` }}>
          {segments.map((seg, i) => (
            <div
              key={i}
              style={
                seg.width === undefined
                  ? { display: "flex" }
                  : { display: "flex", flexShrink: 0, whiteSpace: "nowrap", width: seg.width * size }
              }
            >
              {seg.text}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
