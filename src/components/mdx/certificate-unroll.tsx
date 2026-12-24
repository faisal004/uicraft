"use client";

import { memo, type MouseEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const SEGMENTS = 52;
const TURNS = 1.3;
const CORE = 0.018;
const THICKNESS = 0.0052;
const RATIO = 0.66;
const STIFFNESS = 20;
const DAMPING = 8.4;
const OPEN = 0.965;
const TILE = 12;
const MAX_MARKS = 8;
const DROP = 0.4;

type Mark = { id: number; x: number; y: number; turn: number };

const FIRST_MARK: Mark = { id: 0, x: 33.4, y: 20.4, turn: -9 };

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

const WAX = Array.from({ length: 72 }, (_, i) => {
  const angle = (i / 72) * Math.PI * 2;
  const radius = 45 + Math.sin(angle * 3 + 1) * 2.4 + Math.sin(angle * 7) * 1.3;
  return `${(50 + Math.cos(angle) * radius).toFixed(2)}% ${(50 + Math.sin(angle) * radius).toFixed(2)}%`;
}).join(", ");

function WaxSeal({ x, y, turn }: Mark) {
  return (
    <div
      className="absolute size-[6.4em]"
      style={{
        left: `${x - 3.2}em`,
        top: `${y - 3.2}em`,
        transform: `rotate(${turn}deg)`,
        filter: "drop-shadow(0 0.12em 0.12em rgb(60 20 10 / 45%))",
      }}
    >
      <div
        className="absolute inset-0"
        style={{ clipPath: `polygon(${WAX})`, background: "radial-gradient(circle at 34% 28%, #f0705a, #cf3523 45%, #9f2113)" }}
      />
      <div
        className="absolute inset-[17%] rounded-full bg-[#c22f1e]"
        style={{ boxShadow: "inset 0.12em 0.16em 0.25em rgb(80 8 0 / 65%), 0.06em 0.08em 0.08em rgb(255 190 170 / 55%)" }}
      />
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="6">
          <path d="M36 37v15a14 14 0 0 0 28 0V37" stroke="#7d1408" transform="translate(-1 -1.4)" />
          <path d="M36 37v15a14 14 0 0 0 28 0V37" stroke="#ee7a65" />
        </g>
      </svg>
    </div>
  );
}

const CertificateFace = memo(function CertificateFace({ width, marks }: { width: number; marks: Mark[] }) {
  return (
    <div
      className="relative h-full bg-[#f8f3e6] text-[#26304a]"
      style={{ width, fontSize: width / 40, fontFamily: 'Georgia, "Times New Roman", serif' }}
    >
      <div className="absolute inset-[1em] border-[0.28em] border-double border-[#3b5bdb]/70" />
      <div className="absolute inset-[1.75em] border border-dashed border-[#3b5bdb]/35" />
      <div className="absolute inset-0 flex flex-col items-center justify-center pb-[2.6em] text-center">
        <p className="m-0 text-[2.3em] leading-none tracking-[-0.02em]">Certificate of Unrolling</p>
        <p className="mt-[2em] mb-0 text-[1.05em] italic leading-none text-[#26304a]/70">This is to certify that</p>
        <p className="mt-[0.4em] mb-0 text-[4em] italic leading-none tracking-[-0.03em] text-[#2f4bc4]">Ada Lorenz</p>
        <p className="mt-[1.1em] mb-0 text-[1.05em] italic leading-none text-[#26304a]/70">
          opened this without tearing it
        </p>
      </div>
      <svg viewBox="0 0 90 30" className="absolute bottom-[4.1em] left-[4.2em] w-[7.4em]" aria-hidden="true">
        <path
          d="M4 22C10 4 17 1 16 9S6 27 12 24s9-13 13-13-3 11 2 10 6-9 9-8-1 8 3 7 5-14 9-16-4 17 1 16 8-8 12-7 6 5 20 1"
          fill="none"
          stroke="#26304a"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute bottom-[2.9em] left-[4em] w-[9em] border-t border-[#26304a]/40 pt-[0.5em] text-center text-[0.85em] leading-none text-[#26304a]/70">
        UICraft
      </div>
      {marks.map((mark) => (
        <WaxSeal key={mark.id} {...mark} />
      ))}
    </div>
  );
});

const STAMP = [
  { z: 0, size: 5, color: "#8a5a1c" },
  { z: 0.35, size: 5, color: "#a87328" },
  { z: 0.7, size: 5, color: "#e2b45a" },
  ...Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    return { z: 1 + t * 7, size: 2 + Math.sin(Math.max(0, t - 0.3) * 4.1) * 1.9, color: `hsl(20 48% ${15 + t * 17}%)` };
  }),
];

function Stamp({ mark, width, onHit, onDone }: { mark: Mark; width: number; onHit: () => void; onDone: () => void }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body = bodyRef.current;
    const shadow = shadowRef.current;
    if (!body || !shadow) return;
    const timing = { duration: 950, fill: "both" as const };
    const fall = body.animate(
      [
        { transform: "translateZ(30em)", easing: "cubic-bezier(0.5, 0, 0.9, 0.5)" },
        { transform: "translateZ(0em)", offset: DROP },
        { transform: "translateZ(0em)", offset: 0.62, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
        { transform: "translateZ(30em)" },
      ],
      timing,
    );
    const fades = Array.from(body.children, (disc) =>
      disc.animate([{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], timing),
    );
    const cast = shadow.animate(
      [
        { transform: "translate(4em, 5em) scale(1.9)", opacity: 0 },
        { transform: "translate(0.3em, 0.4em) scale(1)", opacity: 0.6, offset: DROP },
        { transform: "translate(0.3em, 0.4em) scale(1)", opacity: 0.6, offset: 0.62 },
        { transform: "translate(4em, 5em) scale(1.9)", opacity: 0 },
      ],
      timing,
    );
    const hit = window.setTimeout(onHit, timing.duration * DROP);
    fall.onfinish = onDone;
    return () => {
      window.clearTimeout(hit);
      fall.cancel();
      cast.cancel();
      fades.forEach((fade) => fade.cancel());
    };
  }, [onDone, onHit]);

  return (
    <div
      className="pointer-events-none absolute top-0 left-0 [transform-style:preserve-3d]"
      style={{ fontSize: width / 40, transform: `translate3d(${mark.x}em, ${mark.y}em, 1px)` }}
    >
      <div ref={shadowRef} className="absolute -top-[2.7em] -left-[2.7em] size-[5.4em] rounded-full bg-[#2a1c0c] opacity-0 blur-[0.4em]" />
      <div ref={bodyRef} className="absolute [transform-style:preserve-3d]">
        {STAMP.map(({ z, size, color }, i) => (
          <div
            key={z}
            className="absolute rounded-full"
            style={{
              width: `${size}em`,
              height: `${size}em`,
              left: `${-size / 2}em`,
              top: `${-size / 2}em`,
              transform: `translateZ(${z}em)`,
              background:
                i < 3 || i === STAMP.length - 1
                  ? `radial-gradient(circle at 34% 28%, rgb(255 255 255 / 45%), transparent 60%), ${color}`
                  : color,
            }}
          />
        ))}
      </div>
    </div>
  );
}

const BACK = {
  backgroundColor: "#e9dfc6",
  backgroundImage:
    "linear-gradient(45deg, transparent 46%, rgb(59 91 219 / 26%) 46% 54%, transparent 54%), linear-gradient(-45deg, transparent 46%, rgb(59 91 219 / 26%) 46% 54%, transparent 54%)",
  backgroundSize: `${TILE}px ${TILE}px`,
};

function useScroll(initial: number) {
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(initial);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => setWidth(root.clientWidth));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  const paint = useCallback(() => {
    const root = rootRef.current;
    if (!root || !width) return;
    const find = (name: string) => root.querySelector<HTMLElement>(`[data-part="${name}"]`);
    const open = clamp(progressRef.current) * width;
    const left = width - open;
    const core = CORE * width;
    const thickness = THICKNESS * width;
    const radius = Math.sqrt(core * core + (left * thickness) / Math.PI);
    const curl = clamp(left / (core * 5));
    const bend = curl * curl * (3 - 2 * curl);
    const arc = Math.min(left, TURNS * Math.PI * 2 * radius);
    const step = arc / SEGMENTS;
    const overlap = Math.min(0.7, step * 0.6);

    const world = find("world");
    const sheet = find("sheet");
    const shade = find("shade");
    const ground = find("ground");
    const handle = find("handle");
    if (world) world.style.transform = `rotateX(16deg) translateX(${left / 2}px)`;
    if (sheet) sheet.style.width = `${Math.min(width, open + 0.8)}px`;
    if (shade) {
      shade.style.width = `${radius * 2.6}px`;
      shade.style.opacity = `${clamp(((arc / radius) * bend - 1.4) / 2)}`;
    }
    if (ground) ground.style.width = `${open + radius * 1.5 * bend}px`;
    if (handle) handle.style.transform = `translateX(${left / 2 + open}px) translateX(-50%)`;

    let x = open;
    let z = 0;
    let angle = 0;
    root.querySelectorAll<HTMLElement>("[data-segment]").forEach((segment, i) => {
      const r = Math.max(core * 0.6, radius - (thickness * angle) / (Math.PI * 2));
      const turn = (step / r) * bend;
      const facing = angle + turn / 2;
      const start = open + i * step;
      segment.style.width = `${step + overlap}px`;
      segment.style.transform = `translate3d(${x}px, 0, ${z}px) rotateY(${-facing}rad)`;
      const [front, back] = segment.children as unknown as HTMLElement[];
      (front.firstElementChild as HTMLElement).style.transform = `translateX(${-start}px)`;
      const inside = 0.42 * (1 - Math.cos(Math.min(facing, Math.PI))) * bend;
      (front.lastElementChild as HTMLElement).style.opacity = `${Math.min(0.7, inside)}`;
      back.style.backgroundPosition = `${(start + step + overlap) % TILE}px 0`;
      const light = clamp(-0.5 * Math.sin(facing) - 0.87 * Math.cos(facing));
      (back.firstElementChild as HTMLElement).style.opacity = `${0.62 * (1 - light)}`;
      x += Math.cos(facing) * step;
      z += Math.sin(facing) * step;
      angle += turn;
    });
  }, [width]);

  useLayoutEffect(paint, [paint]);

  return { rootRef, progressRef, width, paint };
}

function Paper({
  width,
  marks,
  onStamp,
  children,
}: {
  width: number;
  marks: Mark[];
  onStamp?: (event: MouseEvent<HTMLDivElement>) => void;
  children?: ReactNode;
}) {
  if (!width) return null;
  return (
    <div className="absolute inset-0" style={{ perspective: width * 2.2, perspectiveOrigin: "50% 40%" }}>
      <div data-part="world" className="absolute inset-0 [transform-style:preserve-3d]">
        <div
          data-part="ground"
          className="absolute inset-y-0 left-0 bg-black/45 blur-lg"
          style={{ transform: "translate3d(6px, 10px, -2px)" }}
        />
        <div data-part="sheet" className="absolute inset-y-0 left-0 overflow-hidden">
          <CertificateFace width={width} marks={marks} />
          <div data-part="shade" className="absolute inset-y-0 right-0 bg-linear-to-l from-[#3a2f18]/55 to-transparent" />
          {onStamp && <div className="absolute inset-0 cursor-crosshair" onClick={onStamp} />}
        </div>
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <div
            key={i}
            data-segment
            className="absolute inset-y-0 left-0 origin-left [transform-style:preserve-3d]"
          >
            <div className="absolute inset-0 overflow-hidden backface-hidden">
              <CertificateFace width={width} marks={marks} />
              <div className="absolute inset-0 bg-[#3a2f18]" />
            </div>
            <div className="absolute inset-0 rotate-y-180 backface-hidden" style={BACK}>
              <div className="absolute inset-0 bg-[#3a2f18]" />
            </div>
          </div>
        ))}
        {children}
      </div>
    </div>
  );
}

const NO_MARKS: Mark[] = [];
const FIRST_MARKS = [FIRST_MARK];

export function CertificateUnrollDemo() {
  const { rootRef, progressRef, width, paint } = useScroll(0);
  const [open, setOpen] = useState(true);
  const [marks, setMarks] = useState(NO_MARKS);
  const [falling, setFalling] = useState<Mark | null>(null);
  const greeted = useRef(false);
  const nextId = useRef(1);
  const frame = useRef(0);
  const velocity = useRef(0);
  const drag = useRef<{ x: number; from: number; last: number; at: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const target = useRef(OPEN);

  const press = useCallback((mark: Mark) => {
    setMarks((current) => [...current, mark].slice(-MAX_MARKS));
  }, []);

  const stamp = useCallback(
    (mark: Mark) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) press(mark);
      else setFalling(mark);
    },
    [press],
  );

  const onHit = useCallback(() => {
    if (!falling) return;
    press(falling);
    rootRef.current?.animate(
      [{ transform: "none" }, { transform: "translateY(3px) scale(0.992)", offset: 0.25 }, { transform: "none" }],
      { duration: 260, easing: "ease-out" },
    );
  }, [falling, press, rootRef]);

  const onDone = useCallback(() => setFalling(null), []);

  const onStamp = (event: MouseEvent<HTMLDivElement>) => {
    if (falling) return;
    const em = width / 40;
    const id = nextId.current++;
    stamp({
      id,
      x: clamp(event.nativeEvent.offsetX / em, 3, 37),
      y: clamp(event.nativeEvent.offsetY / em, 3, RATIO * 40 - 3),
      turn: ((id * 47) % 50) - 25,
    });
  };

  const settle = useCallback(
    (goal: number) => {
      target.current = goal;
      const greet = () => {
        if (greeted.current || goal !== OPEN) return;
        greeted.current = true;
        stamp(FIRST_MARK);
      };
      cancelAnimationFrame(frame.current);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        progressRef.current = goal;
        paint();
        greet();
        return;
      }
      let previous = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.032, Math.max(0, (now - previous) / 1000));
        previous = now;
        velocity.current += ((goal - progressRef.current) * STIFFNESS - velocity.current * DAMPING) * dt;
        progressRef.current = clamp(progressRef.current + velocity.current * dt);
        const done = Math.abs(goal - progressRef.current) < 0.0005 && Math.abs(velocity.current) < 0.005;
        if (done) {
          progressRef.current = goal;
          velocity.current = 0;
        } else {
          frame.current = requestAnimationFrame(tick);
        }
        paint();
        if (progressRef.current > OPEN - 0.012) greet();
      };
      frame.current = requestAnimationFrame(tick);
    },
    [paint, progressRef, stamp],
  );

  useEffect(() => {
    if (!width || drag.current) return;
    const timer = window.setTimeout(() => settle(target.current), 350);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame.current);
    };
  }, [settle, width]);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    cancelAnimationFrame(frame.current);
    velocity.current = 0;
    suppressClick.current = false;
    drag.current = { x: event.clientX, from: progressRef.current, last: progressRef.current, at: event.timeStamp, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const held = drag.current;
    if (!held) return;
    if (!held.moved && Math.abs(event.clientX - held.x) < 4) return;
    held.moved = true;
    progressRef.current = clamp(held.from + ((event.clientX - held.x) * 2) / width);
    const elapsed = Math.max(1, event.timeStamp - held.at) / 1000;
    velocity.current = clamp((progressRef.current - held.last) / elapsed, -4, 4);
    held.last = progressRef.current;
    held.at = event.timeStamp;
    paint();
  };

  const release = (event: PointerEvent<HTMLButtonElement>) => {
    const held = drag.current;
    drag.current = null;
    if (!held?.moved) return;
    suppressClick.current = true;
    if (event.timeStamp - held.at > 80) velocity.current = 0;
    const next = progressRef.current + velocity.current * 0.2 > 0.5;
    setOpen(next);
    settle(next ? OPEN : 0);
  };

  const toggle = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    setOpen(!open);
    settle(open ? 0 : OPEN);
  };

  return (
    <div className="craft-fill not-prose relative grid min-h-[30rem] w-full place-items-center overflow-hidden px-6 py-12 sm:px-12">
      <div ref={rootRef} className="relative w-full max-w-[42rem]" style={{ aspectRatio: 1 / RATIO }}>
        <div className="absolute inset-0" aria-hidden="true">
          <Paper width={width} marks={marks} onStamp={onStamp}>
            {falling && <Stamp key={falling.id} mark={falling} width={width} onHit={onHit} onDone={onDone} />}
          </Paper>
        </div>
        <button
          type="button"
          data-part="handle"
          aria-expanded={open}
          aria-label="Certificate"
          onClick={toggle}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={release}
          onPointerCancel={release}
          className="absolute inset-y-0 left-0 w-16 cursor-grab touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        />
      </div>
      <p data-og-hide className="absolute bottom-5 m-0 text-[13px] text-muted-foreground">
        Drag the curled edge, or click the paper to stamp it
      </p>
    </div>
  );
}

export function CertificateUnrollThumbnail() {
  const { rootRef, width } = useScroll(0.62);
  return (
    <div ref={rootRef} className="relative w-full max-w-60" style={{ aspectRatio: 1 / RATIO }} aria-hidden="true">
      <Paper width={width} marks={FIRST_MARKS} />
    </div>
  );
}
