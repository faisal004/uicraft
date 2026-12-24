const SIDE = 7;
const RATIO = SIDE / (SIDE - 2);
const LEVELS = 11;
const TILE = 250 / SIDE;
const DIGITS = ["abcdef", "bc", "abged", "abgcd"];
const SEGMENTS: Record<string, string> = {
  a: "M-6 -13H6",
  b: "M8 -11V-2",
  c: "M8 2V11",
  d: "M-6 13H6",
  e: "M-8 2V11",
  f: "M-8 -11V-2",
  g: "M-6 0H6",
};
const pathFor = (segments: string) => [...segments].map((segment) => SEGMENTS[segment]).join("");

const TILES = Array.from({ length: LEVELS }, (_, level) => level).flatMap((level) => {
  const scale = RATIO ** -level;
  return Array.from({ length: SIDE * SIDE }, (_, i) => [i % SIDE, Math.floor(i / SIDE)])
    .filter(([col, row]) => col === 0 || row === 0 || col === SIDE - 1 || row === SIDE - 1)
    .map(([col, row]) => {
      const x = (col - (SIDE - 1) / 2) * TILE * scale;
      const y = (row - (SIDE - 1) / 2) * TILE * scale;
      const wave = Math.cos(Math.atan2(-y, x) + Math.hypot(x, y) * 0.035) * 0.5 + 0.5;
      const digit = Math.min(Math.floor(wave * DIGITS.length), DIGITS.length - 1);
      return { key: `${level}-${col}-${row}`, transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})`, digit };
    });
});

export function DigitZoomThumbnail() {
  return (
    <svg
      viewBox="-125 -70 250 140"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full bg-black"
      role="img"
      aria-label="Square rings of red seven-segment digits shrinking into the distance"
    >
      <g fill="none" strokeWidth="3" strokeLinecap="round">
        {TILES.map(({ key, transform, digit }) => (
          <g key={key} transform={transform}>
            <path d={pathFor("abcdefg")} stroke="#3a1010" />
            <path d={pathFor(DIGITS[digit])} stroke="#ff2a12" />
          </g>
        ))}
      </g>
    </svg>
  );
}
