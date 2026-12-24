type Point = [number, number, number];

const TRACK_COLORS = [
  ["#fff1dd", "#d9ccb8", "#b3a691"],
  ["#ef3a1c", "#c92a10", "#961a08"],
  ["#2b211f", "#191110", "#0b0706"],
];

const TURN = 0.42;
const TILT = 0.72;
const DISTANCE = 17;

function project([x, y, z]: Point) {
  const px = x * Math.cos(TURN) - z * Math.sin(TURN);
  const pz = x * Math.sin(TURN) + z * Math.cos(TURN);
  const up = y * Math.cos(TILT) - pz * Math.sin(TILT);
  const depth = DISTANCE - y * Math.sin(TILT) - pz * Math.cos(TILT);
  return { x: 160 + (px / depth) * 390, y: 118 - (up / depth) * 390, depth };
}

function polygon(points: Point[]) {
  return points
    .map(project)
    .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(" ");
}

const cubes = Array.from({ length: 7 }, (_, i) => 2 ** (i - 5)).flatMap((scale) =>
  TRACK_COLORS.flatMap((colors, ring) => {
    const track = ring + 3;
    const perSide = 2 * track + 2;
    const half = ((2 * track + 1) / perSide / 2) * scale;
    return Array.from({ length: perSide }, (_, i) => {
      const at = i * 4 + ring;
      const side = Math.floor(at / perSide) % 4;
      const along = -(track + 0.5) + ((2 * track + 1) / perSide) * (at % perSide);
      const c = [1, 0, -1, 0][side];
      const s = [0, 1, 0, -1][side];
      const x = (c * along + s * (track + 0.5)) * scale;
      const z = (s * along - c * (track + 0.5)) * scale;
      return { x, z, half, colors, depth: project([x, half, z]).depth };
    });
  }),
)
  .filter(({ depth, x, z, half }) => {
    const center = project([x, half, z]);
    return depth > 3 && center.x > -70 && center.x < 390 && center.y > -70 && center.y < 310;
  })
  .sort((a, b) => b.depth - a.depth);

export function RollingCubesThumbnail() {
  return (
    <svg
      viewBox="0 0 320 240"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      role="img"
      aria-label="Cream, red, and black cubes circling into a vanishing point"
    >
      <rect width="320" height="240" fill="#e5492a" />
      {cubes.map(({ x, z, half: h, colors }, i) => {
        const l = x - h;
        const r = x + h;
        const b = z - h;
        const f = z + h;
        const t = h * 2;
        return (
          <g key={i}>
            <polygon points={polygon([[l, 0, f], [r, 0, f], [r + t, 0, f - h], [r + t, 0, b - h], [r, 0, b]])} fill="#7d1a0b" opacity="0.55" />
            <polygon points={polygon([[l, 0, f], [r, 0, f], [r, t, f], [l, t, f]])} fill={colors[1]} />
            <polygon points={polygon([[l, 0, b], [l, 0, f], [l, t, f], [l, t, b]])} fill={colors[2]} />
            <polygon points={polygon([[l, t, b], [r, t, b], [r, t, f], [l, t, f]])} fill={colors[0]} />
          </g>
        );
      })}
    </svg>
  );
}
