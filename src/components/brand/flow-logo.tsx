import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The AIBOS logo: the name with a dot on each side, and a line
 * running from each dot around the name, for one linked system.
 *
 * Drawn as shapes, name included, so it is sharp at every size and needs no
 * font. `mark` is the short form, an "A" inside the same two lines, for
 * square and narrow places. Below about 60px tall the shine is left out
 * (`shine`), because at that size it only blurs the dots.
 *
 * The colours are the system's own (globals.css, .flow-logo): deep navy and
 * light blue on white, a brighter blue on dark. `tone` fixes one of the two
 * for surfaces that don't follow the theme.
 */
// Drawn on a grid of 4, so at 38px tall (its size in every header) the
// letters, lines and dots start and end on whole pixels and stay crisp.
const FULL = {
  box: "8 24 384 152",
  name: "M96.3 123.4 114.2 77.2H125.6L143.6 123.4H132.3L129 114.7H110.9L107.5 123.4ZM114.3 105.3H125.5L119.9 90.5ZM150.6 123.4V77.2H161.2V123.4ZM172.2 123.4V77.2H188.3Q193.1 77.2 196.7 78.7Q200.3 80.1 202.4 83.1Q204.4 86.1 204.4 90.6Q204.4 93 203.2 95.2Q201.9 97.4 199.6 99Q202.8 100.7 204.5 103.4Q206.2 106.1 206.2 110Q206.2 114.3 204.2 117.3Q202.2 120.3 198.7 121.9Q195.2 123.4 190.5 123.4ZM182.5 114H189.4Q192.1 114 193.6 112.6Q195.2 111.2 195.2 109Q195.2 106.6 193.6 105.3Q191.9 103.9 189 103.9H182.5ZM182.5 95.4H188Q190.5 95.4 192.1 94.1Q193.6 92.8 193.6 90.5Q193.6 88.1 192 86.8Q190.3 85.5 187.6 85.5H182.5ZM236.4 124.2Q229.3 124.2 223.8 121.2Q218.3 118.1 215.2 112.7Q212.1 107.3 212.1 100.4Q212.1 93.4 215.2 88Q218.3 82.6 223.8 79.6Q229.2 76.5 236.3 76.5Q243.4 76.5 248.8 79.6Q254.3 82.6 257.3 88Q260.4 93.4 260.4 100.4Q260.4 107.3 257.4 112.7Q254.3 118.1 248.9 121.2Q243.5 124.2 236.4 124.2ZM236.4 114.5Q240.3 114.5 243.3 112.7Q246.2 110.9 247.9 107.7Q249.6 104.5 249.6 100.4Q249.6 96.3 247.9 93.1Q246.1 89.9 243.2 88Q240.2 86.2 236.3 86.2Q232.4 86.2 229.4 88Q226.4 89.9 224.7 93Q223 96.2 223 100.4Q223 104.5 224.7 107.7Q226.5 110.9 229.5 112.7Q232.5 114.5 236.4 114.5ZM284.7 124.2Q281.4 124.2 278.3 123.3Q275.2 122.5 272.8 120.9Q270.3 119.4 268.7 117.4Q267.1 115.4 266.7 113.2L277.2 110.2Q277.9 112.2 279.8 113.6Q281.6 115 284.4 115.1Q287.1 115.1 288.9 113.8Q290.7 112.5 290.7 110.3Q290.7 108.7 289.4 107.5Q288.1 106.2 285.7 105.6L279.2 103.9Q275.8 103 273.2 101.2Q270.7 99.4 269.3 96.7Q267.9 94 267.9 90.6Q267.9 83.9 272.3 80.2Q276.7 76.4 284.8 76.4Q289.1 76.4 292.5 77.6Q295.8 78.9 298.1 81.2Q300.5 83.6 301.9 87.2L291.4 90.3Q290.9 88.5 289.1 87.1Q287.4 85.6 284.6 85.6Q281.8 85.6 280.3 86.9Q278.7 88.1 278.7 90.5Q278.7 92.1 280 93.2Q281.2 94.3 283.4 94.9L290 96.5Q295.6 97.9 298.7 101.7Q301.8 105.5 301.8 110.3Q301.8 114.6 299.8 117.7Q297.8 120.9 294 122.5Q290.1 124.2 284.7 124.2Z",
  nameAt: "translate(-42.55 -21.57) scale(1.2121)",
  top: "M28 100A172 68 0 0 1 296 44",
  bottom: "M372 100A172 68 0 0 1 104 156",
  dots: [[28, 100], [372, 100], [296, 44], [104, 156]],
  big: 20,
  small: 12,
  line: 8,
};
const MARK = {
  box: "4 14 192 172",
  name: "M69.2 130.5 92.6 70.3H107.4L130.8 130.5H116.1L111.8 119.1H88.2L83.8 130.5ZM92.7 106.9H107.3L100 87.6Z",
  top: "M28.0 100.0A72 72 0 0 1 144.3 43.3",
  bottom: "M172.0 100.0A72 72 0 0 1 55.7 156.7",
  dots: [[28, 100], [172, 100], [144.3, 43.3], [55.7, 156.7]],
  big: 19,
  small: 10.5,
  line: 9,
  nameAt: undefined,
};

export function FlowLogo({
  mark = false,
  shine = false,
  tone = "auto",
  className,
}: {
  mark?: boolean;
  shine?: boolean;
  tone?: "auto" | "on-dark" | "on-light";
  className?: string;
}) {
  const id = useId();
  const s = mark ? MARK : FULL;
  const url = (name: string) => `url(#${id}${name})`;
  const width = shine ? 7 : s.line;
  const stops = (name: string, from: string, to: string, down = false) => (
    <linearGradient id={`${id}${name}`} x1={down ? 0.2 : 0} y1="0" x2={down ? 0.8 : 1} y2={down ? 1 : 0}>
      <stop offset="0" style={{ stopColor: `var(${from})` }} />
      <stop offset="1" style={{ stopColor: `var(${to})` }} />
    </linearGradient>
  );

  return (
    <svg viewBox={s.box} aria-hidden="true" focusable="false" className={cn("flow-logo block w-auto shrink-0", tone !== "auto" && tone, className)}>
      <defs>
        {stops("t", "--fl-top-1", "--fl-top-2")}
        {stops("b", "--fl-low-1", "--fl-low-2")}
        {stops("l", "--fl-left-1", "--fl-left-2", true)}
        {stops("r", "--fl-right-1", "--fl-right-2", true)}
        {shine && (
          <>
            <radialGradient id={`${id}h`} cx=".34" cy=".26" r=".5">
              <stop offset="0" stopColor="#fff" stopOpacity=".6" />
              <stop offset=".45" stopColor="#fff" stopOpacity=".16" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}k`} x1="0" y1="0" x2=".7" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".9" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".1" />
              <stop offset="1" stopColor="#fff" stopOpacity=".55" />
            </linearGradient>
          </>
        )}
      </defs>
      <path d={s.top} fill="none" stroke={url("t")} strokeWidth={width} strokeLinecap="round" />
      <path d={s.bottom} fill="none" stroke={url("b")} strokeWidth={width} strokeLinecap="round" />
      {s.dots.map(([x, y], i) => {
        const r = i < 2 ? s.big : s.small;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill={url(i % 2 ? "r" : "l")} />
            {shine && <circle cx={x} cy={y} r={r} fill={url("h")} />}
            {shine && <circle cx={x} cy={y} r={r - 0.8} fill="none" stroke={url("k")} strokeWidth="1.5" />}
          </g>
        );
      })}
      <path d={s.name} transform={s.nameAt} style={{ fill: "var(--fl-name)" }} />
    </svg>
  );
}
