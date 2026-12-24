import styles from "./mascot.module.css";

const backFlakes = [[14, 12, 3], [47, 6, 2.4], [90, 16, 2.6], [30, 58, 2.6], [70, 48, 3], [6, 82, 2.4]];
const frontFlakes = [[9, 30, 3.4], [91, 46, 3.6], [20, 88, 2.8], [83, 94, 3]];

export function Snowfall({ front = false }: { front?: boolean }) {
  return (
    <g className={front ? styles.snowFront : styles.snowBack}>
      {(front ? frontFlakes : backFlakes).map(([x, y, r]) => (
        <g key={x} className="fill-[#b5c8ff] dark:fill-white">
          <circle cx={x} cy={y} r={r} />
          <circle cx={x} cy={y - 100} r={r} />
        </g>
      ))}
    </g>
  );
}

export function SnowDrift({ id }: { id: string }) {
  return (
    <>
      <linearGradient id={`${id}-drift`} x2="0" y2="1">
        <stop stopColor="#fff" />
        <stop offset="1" stopColor="#c3d2ff" />
      </linearGradient>
      <path d="M-2 88C10 81 24 84 36 90C48 95 60 93 70 88C82 82 94 83 102 88V102H-2Z" fill={`url(#${id}-drift)`} />
    </>
  );
}

export function ChristmasCap({ id }: { id: string }) {
  return (
    <g transform="rotate(-7 50 32)">
      <linearGradient id={`${id}-cap`} x2="1" y2="1">
        <stop stopColor="#ff5a55" />
        <stop offset="0.55" stopColor="#df2430" />
        <stop offset="1" stopColor="#a3101f" />
      </linearGradient>
      <linearGradient id={`${id}-fur`} x2="0" y2="1">
        <stop offset="0.3" stopColor="#fff" />
        <stop offset="1" stopColor="#c9d5f5" />
      </linearGradient>
      <path d="M26 31C27 10 38 -9 55 -11C70 -12 81 -4 85 9L80 18C76 21 74 25 74 31Z" fill={`url(#${id}-cap)`} />
      <path d="M68 7C63 3 58 3 53 6" fill="none" stroke="#8f0d1b" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
      <g fill={`url(#${id}-fur)`} stroke="#8fa3d6" strokeOpacity="0.55" strokeWidth="1.2">
        <circle cx="82" cy="14" r="8" />
        <rect x="21" y="25" width="58" height="14" rx="7" />
      </g>
    </g>
  );
}
