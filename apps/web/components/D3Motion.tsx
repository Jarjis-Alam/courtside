"use client";

import React, { useEffect, useRef, useState } from "react";
import { createSpring, prefersReducedMotion, type SpringPresetName } from "@/lib/d3motion";

/* -------------------------------------------------------------------------- */
/*  D3Reveal — Staggered spring-feel entrance (opacity + transform only)       */
/* -------------------------------------------------------------------------- */
type D3RevealProps = {
  children: React.ReactNode;
  delay?: number; // ms
  y?: number; // px offset
  scale?: number;
  className?: string;
  as?: "div" | "section" | "article" | "li" | "tr";
};

export function D3Reveal({
  children,
  delay = 0,
  y = 14,
  scale = 0.992,
  className = "",
  as = "div",
}: D3RevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShown(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -24px 0px" }
    );
    observer.observe(el);

    // Fallback in case element is already visible or observer fires late
    const fallback = window.setTimeout(() => setShown(true), 220 + delay);
    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, [delay]);

  const Tag = as as React.ElementType;

  return (
    <Tag
      ref={ref}
      className={`d3-reveal ${shown ? "is-visible" : ""} ${className}`}
      style={
        {
          "--d3-delay": `${delay}ms`,
          "--d3-y": `${y}px`,
          "--d3-scale": scale,
        } as React.CSSProperties
      }
    >
      {children}
    </Tag>
  );
}

/* -------------------------------------------------------------------------- */
/*  D3Odometer — Tabular spring-smoothed numeric counter / bid roll            */
/* -------------------------------------------------------------------------- */
type D3OdometerProps = {
  value: number;
  format?: (n: number) => string;
  className?: string;
  preset?: SpringPresetName;
  popOnChange?: boolean;
};

export function D3Odometer({
  value,
  format = (n) => Math.round(n).toLocaleString("en-IN"),
  className = "",
  preset = "soft",
  popOnChange = false,
}: D3OdometerProps) {
  const [display, setDisplay] = useState(value);
  const [popping, setPopping] = useState(false);
  const springRef = useRef(createSpring(value, preset));
  const prevRef = useRef(value);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    if (prevRef.current === value) return;
    prevRef.current = value;

    if (prefersReducedMotion()) {
      springRef.current.snap(value);
      setDisplay(value);
      return;
    }

    if (popOnChange) {
      setPopping(false);
      // Force reflow via microtask so repeated rapid bids re-trigger the pop
      const id = window.requestAnimationFrame(() => setPopping(true));
      window.setTimeout(() => setPopping(false), 280);
      if (id === -1) return;
    }

    springRef.current.setTarget(value, preset);
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;
      const next = springRef.current.step(dt);
      setDisplay(next);
      if (!springRef.current.isSettled(0.4)) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        springRef.current.snap(value);
        setDisplay(value);
        rafRef.current = null;
      }
    };

    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [value, preset, popOnChange]);

  return (
    <span className={`tabular-nums inline-block ${popping ? "d3-bid-pop" : ""} ${className}`}>
      {format(display)}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  D3Magnetic — Pointer-tracking spring CTA (follow 900,50 -> settle 280,22)  */
/* -------------------------------------------------------------------------- */
type D3MagneticProps = {
  children: React.ReactNode;
  className?: string;
  strength?: number;
  maxShift?: number;
};

export function D3Magnetic({
  children,
  className = "",
  strength = 0.22,
  maxShift = 5,
}: D3MagneticProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const sx = useRef(createSpring(0, "follow"));
  const sy = useRef(createSpring(0, "follow"));
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);

  const runLoop = () => {
    if (rafRef.current !== null) return;
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastRef.current) / 1000;
      lastRef.current = now;
      const x = sx.current.step(dt);
      const y = sy.current.step(dt);
      if (ref.current) {
        ref.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      }
      if (!sx.current.isSettled(0.05) || !sy.current.isSettled(0.05)) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        sx.current.snap(0);
        sy.current.snap(0);
        if (ref.current && Math.abs(x) < 0.1 && Math.abs(y) < 0.1) {
          ref.current.style.transform = "";
        }
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion() || e.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    const cx = Math.max(-maxShift, Math.min(maxShift, dx));
    const cy = Math.max(-maxShift, Math.min(maxShift, dy));
    sx.current.setTarget(cx, "follow");
    sy.current.setTarget(cy, "follow");
    runLoop();
  };

  const handleLeave = () => {
    sx.current.setTarget(0, "settle");
    sy.current.setTarget(0, "settle");
    runLoop();
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`inline-block will-change-transform ${className}`}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  D3LiveDot — Broadcast live radar pulse ring (zero neon glow)               */
/* -------------------------------------------------------------------------- */
export function D3LiveDot({
  active = true,
  className = "",
  color = "bg-primary",
}: {
  active?: boolean;
  className?: string;
  color?: string;
}) {
  return (
    <span className={`relative inline-flex h-2 w-2 shrink-0 ${className}`} aria-hidden="true">
      {active && (
        <span
          className={`d3-radar-ring absolute inline-flex h-full w-full rounded-full ${color}`}
        />
      )}
      <span
        className={`relative inline-flex h-2 w-2 rounded-full ${
          active ? color : "bg-on-surface-muted/50"
        }`}
      />
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  D3ProgressBar — Spring-settled smooth fill bar (scaleX transform only)     */
/* -------------------------------------------------------------------------- */
export function D3ProgressBar({
  ratio,
  className = "",
  barClassName = "bg-primary",
}: {
  ratio: number; // 0..1
  className?: string;
  barClassName?: string;
}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  return (
    <div className={`w-full overflow-hidden bg-surface-container-highest ${className}`}>
      <div
        className={`h-full w-full origin-left d3-bar-fill ${barClassName}`}
        style={{ transform: `scaleX(${clamped.toFixed(4)})` }}
      />
    </div>
  );
}
