'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { createSpring, prefersReducedMotion } from "@/lib/d3motion";

const MOBILE_NAV = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/auction", label: "Live", icon: "gavel" },
  { href: "/players", label: "Pool", icon: "groups" },
  { href: "/team", label: "Team", icon: "shield" },
  { href: "/admin", label: "Admin", icon: "tune" },
];

export default function MobileBottomNav() {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const leftSpring = useRef(createSpring(0, "lead"));
  const rightSpring = useRef(createSpring(0, "trail"));
  const initRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);

  const isActive = useCallback(
    (href: string) => {
      if (href === "/") return pathname === "/";
      return pathname === href || pathname.startsWith(`${href}/`);
    },
    [pathname]
  );

  const activeIndex = MOBILE_NAV.findIndex((item) => isActive(item.href));

  useEffect(() => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;
    if (!nav || !indicator || activeIndex < 0) {
      if (indicator) indicator.style.opacity = "0";
      return;
    }

    const slotWidth = nav.getBoundingClientRect().width / MOBILE_NAV.length;
    const targetLeft = activeIndex * slotWidth;
    const targetRight = targetLeft + slotWidth;
    indicator.style.opacity = "1";

    if (!initRef.current || prefersReducedMotion()) {
      initRef.current = true;
      leftSpring.current.snap(targetLeft);
      rightSpring.current.snap(targetRight);
      indicator.style.transform = `translate3d(${targetLeft}px, 0, 0)`;
      indicator.style.width = `${slotWidth}px`;
      return;
    }

    const movingRight = targetLeft > leftSpring.current.value;
    leftSpring.current.setTarget(targetLeft, movingRight ? "trail" : "lead");
    rightSpring.current.setTarget(targetRight, movingRight ? "lead" : "trail");

    if (rafRef.current !== null) return;
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastRef.current) / 1000;
      lastRef.current = now;
      const l = leftSpring.current.step(dt);
      const r = rightSpring.current.step(dt);
      if (indicatorRef.current) {
        indicatorRef.current.style.transform = `translate3d(${l.toFixed(2)}px, 0, 0)`;
        indicatorRef.current.style.width = `${Math.max(0, r - l).toFixed(2)}px`;
      }
      if (!leftSpring.current.isSettled(0.25) || !rightSpring.current.isSettled(0.25)) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        leftSpring.current.snap(targetLeft);
        rightSpring.current.snap(targetRight);
        if (indicatorRef.current) {
          indicatorRef.current.style.transform = `translate3d(${targetLeft}px, 0, 0)`;
          indicatorRef.current.style.width = `${slotWidth}px`;
        }
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeIndex]);

  return (
    <nav
      ref={navRef}
      aria-label="Mobile Primary"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0A0A0C] border-t border-outline grid grid-cols-5 h-16"
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="absolute top-0 left-0 h-[2px] bg-primary pointer-events-none opacity-0 will-change-transform"
      />
      {MOBILE_NAV.map((item) => {
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`d3-press flex flex-col items-center justify-center gap-1 transition-colors duration-200 ${
              active
                ? "text-primary"
                : "text-on-surface-muted hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {item.icon}
            </span>
            <span className="text-label-sm uppercase">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
