'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { createSpring, prefersReducedMotion } from "@/lib/d3motion";

type Props = {
  subtitle?: string;
  rightSlot?: React.ReactNode;
};

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/auction", label: "Live Room" },
  { href: "/players", label: "Catalogue" },
  { href: "/team", label: "Team" },
  { href: "/results", label: "Results" },
  { href: "/admin", label: "Admin" },
];

export default function BroadcastHeader({
  subtitle = "PLAYER AUCTION",
  rightSlot,
}: Props) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const leftSpring = useRef(createSpring(0, "lead"));
  const rightSpring = useRef(createSpring(0, "trail"));
  const initializedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);

  const isActive = useCallback(
    (href: string) => {
      if (href === "/") return pathname === "/";
      return pathname === href || pathname.startsWith(`${href}/`);
    },
    [pathname]
  );

  const activeIndex = NAV_ITEMS.findIndex((item) => isActive(item.href));

  const animateToActive = useCallback(
    (snap = false) => {
      const nav = navRef.current;
      const indicator = indicatorRef.current;
      const el = activeIndex >= 0 ? itemRefs.current[activeIndex] : null;
      if (!nav || !indicator || !el) {
        if (indicator) indicator.style.opacity = "0";
        return;
      }

      const navRect = nav.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetLeft = elRect.left - navRect.left;
      const targetRight = elRect.right - navRect.left;

      indicator.style.opacity = "1";

      if (snap || !initializedRef.current || prefersReducedMotion()) {
        initializedRef.current = true;
        leftSpring.current.snap(targetLeft);
        rightSpring.current.snap(targetRight);
        indicator.style.transform = `translate3d(${targetLeft}px, 0, 0)`;
        indicator.style.width = `${Math.max(0, targetRight - targetLeft)}px`;
        return;
      }

      // d3motion-pro dual-edge rubber-band spring:
      // moving edge uses `lead` (620, 36), lagging edge uses `trail` (190, 19)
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
            indicatorRef.current.style.width = `${Math.max(0, targetRight - targetLeft)}px`;
          }
          rafRef.current = null;
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    },
    [activeIndex]
  );

  useEffect(() => {
    animateToActive(false);
    const onResize = () => animateToActive(true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [animateToActive]);

  return (
    <header className="bg-[#0A0A0C] border-b border-outline sticky top-0 z-30">
      <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl h-16 flex items-center justify-between gap-gutter-md">
        {/* Brand Lockup */}
        <Link
          href="/"
          className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary shrink-0 d3-press"
        >
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="material-symbols-outlined text-primary text-[26px] leading-none transition-transform duration-300 ease-out hover:rotate-45">
              sports_basketball
            </span>
            <span className="font-headline text-[30px] leading-none italic tracking-wider text-on-surface">
              IBL
            </span>
          </span>
          <span className="hidden sm:flex flex-col border-l border-outline pl-2.5 leading-none">
            <span className="font-headline text-[16px] tracking-[0.08em] text-on-surface whitespace-nowrap">
              INTRA BASKETBALL LEAGUE
            </span>
            <span className="text-[9px] font-bold tracking-[0.18em] text-primary uppercase mt-0.5 whitespace-nowrap">
              {subtitle}
            </span>
          </span>
        </Link>

        {/* Primary Nav with d3motion Dual-Edge Spring Underline */}
        <nav
          ref={navRef}
          aria-label="Primary"
          className="hidden md:flex items-center gap-gutter-lg relative h-full"
        >
          {NAV_ITEMS.map((item, idx) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                className={`h-full inline-flex items-center text-label-md uppercase font-label tracking-wider transition-colors duration-200 whitespace-nowrap ${
                  active
                    ? "text-primary"
                    : "text-on-surface-muted hover:text-on-surface"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <span
            ref={indicatorRef}
            aria-hidden="true"
            className="absolute bottom-0 left-0 h-[2px] bg-primary pointer-events-none opacity-0 will-change-transform"
          />
        </nav>

        {/* Right Slot */}
        <div className="flex items-center gap-gutter-md shrink-0">
          {rightSlot ?? (
            <Link
              href="/auction"
              className="d3-press inline-flex items-center justify-center gap-1.5 bg-primary text-on-primary px-gutter-md py-2 rounded-sm uppercase tracking-wider font-label text-label-md font-bold hover:bg-burnt-orange hover:text-on-primary-container whitespace-nowrap"
            >
              <span>ENTER AUCTION</span>
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
