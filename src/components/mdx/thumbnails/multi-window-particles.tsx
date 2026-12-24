const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const WINDOWS = [
  { x: 14, y: 20, w: 100, h: 84, color: "#7dffb0" },
  { x: 136, y: 46, w: 100, h: 84, color: "#8fb4ff" },
];

const centers = WINDOWS.map(({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 + 4 }));

const sphere = Array.from({ length: 170 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 170;
  const ring = Math.sqrt(1 - y * y);
  const depth = (Math.sin(i * GOLDEN_ANGLE) * ring + 1) / 2;
  return { x: Math.cos(i * GOLDEN_ANGLE) * ring * 21, y: y * 21, depth };
});

const stream = Array.from({ length: 150 }, (_, i) => {
  const p = i / 149;
  const [from, to] = centers;
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const sway = Math.cos(p * 17 + (i % 2) * Math.PI) * 7 * Math.sin(p * Math.PI);
  return {
    x: from.x + (to.x - from.x) * p - Math.sin(angle) * sway,
    y: from.y + (to.y - from.y) * p + Math.cos(angle) * sway,
  };
});

export function MultiWindowThumbnail() {
  return (
    <svg
      viewBox="0 0 250 150"
      className="w-full max-w-sm"
      role="img"
      aria-label="Two browser windows, each with a ball of particles, joined by a stream of dots"
    >
      {WINDOWS.map(({ x, y, w, h, color }, index) => (
        <g key={color}>
          <clipPath id={`multi-window-${index}`}>
            <rect x={x} y={y} width={w} height={h} rx="5" />
          </clipPath>
          <g clipPath={`url(#multi-window-${index})`}>
            <rect x={x} y={y} width={w} height={h} fill="#05060a" />
            {stream.map((dot, i) => (
              <circle key={i} cx={dot.x.toFixed(2)} cy={dot.y.toFixed(2)} r="0.8" fill={color} />
            ))}
            {sphere.map((dot, i) => (
              <circle
                key={i}
                cx={(centers[index].x + dot.x).toFixed(2)}
                cy={(centers[index].y + dot.y).toFixed(2)}
                r={(0.4 + dot.depth * 0.6).toFixed(2)}
                fill={color}
                opacity={(0.25 + dot.depth * 0.75).toFixed(2)}
              />
            ))}
            <rect x={x} y={y} width={w} height="9" fill="#24262e" />
            {[5, 10, 15].map((offset) => (
              <circle key={offset} cx={x + offset} cy={y + 4.5} r="1.4" fill="#7c808d" />
            ))}
          </g>
          <rect x={x} y={y} width={w} height={h} rx="5" fill="none" stroke="#7c808d" strokeOpacity="0.5" />
        </g>
      ))}
    </svg>
  );
}
