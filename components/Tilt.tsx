"use client";

import { useRef, type ReactNode, type PointerEvent } from "react";

export function Tilt({ children, className = "", max = 6 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--ry", `${(x - 0.5) * max}deg`);
    el.style.setProperty("--rx", `${(0.5 - y) * max}deg`);
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
  };
  const onLeave = () => {
    ref.current?.style.setProperty("--rx", "0deg");
    ref.current?.style.setProperty("--ry", "0deg");
  };
  return (
    <div ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} className={`tilt relative ${className}`}>
      {children}
    </div>
  );
}

export function World() {
  return (
    <div className="world" aria-hidden>
      <div className="orb" style={{ width: 220, height: 220, top: "12%", left: "6%" }} />
      <div className="orb" style={{ width: 140, height: 140, top: "55%", right: "8%", animationDelay: "-5s" }} />
      <div className="orb" style={{ width: 80, height: 80, top: "30%", right: "30%", animationDelay: "-9s", opacity: 0.35 }} />
      <div className="floor" />
    </div>
  );
}

export function Cube() {
  return (
    <div className="cube-wrap" aria-hidden>
      <div className="cube">
        {["↓", "▶", "4K", "HD", "♪", "✦"].map((c, i) => (
          <div key={i} className="rounded-md">
            {c}
          </div>
        ))}
      </div>
    </div>
  );
}
