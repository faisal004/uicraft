export function RollingCubesThumbnail() {
  return (
    <svg
      viewBox="0 0 320 240"
      className="h-full w-full"
      role="img"
      aria-label="Red and gray cubes rolling across a perspective grid"
    >
      <rect width="320" height="240" fill="#eeeeee" />
      <g stroke="#c4c4c4" strokeWidth="0.8">
        <path d="M0 40 320 122M0 95 320 151M0 146 320 183M0 196 320 220" />
        <path d="M0 236 242 0M75 240 251 0M145 240 263 0M215 240 275 0M285 240 288 0" />
      </g>
      <g>
        <path d="m18 65 46-21 38 19-45 23z" fill="#cfcfcf" />
        <path d="m18 65 39 21v54l-39-21z" fill="#969696" />
        <path d="m57 86 45-23v54l-45 23z" fill="#b4b4b4" />
        <path d="m113 105 30-14 28 13-31 15z" fill="#cf2017" />
        <path d="m113 105 27 14v35l-27-14z" fill="#8e0d07" />
        <path d="m140 119 31-15v36l-31 14z" fill="#b5130b" />
        <path d="m197 133 20-9 17 8-20 10z" fill="#d0d0d0" />
        <path d="m197 133 17 9v22l-17-9z" fill="#999" />
        <path d="m214 142 20-10v22l-20 10z" fill="#b7b7b7" />
        <path d="m254 158 12-5 11 5-12 6z" fill="#cd1b12" />
        <path d="m254 158 11 6v13l-11-6z" fill="#8f0d08" />
        <path d="m265 164 12-6v13l-12 6z" fill="#b4120b" />
      </g>
    </svg>
  );
}
