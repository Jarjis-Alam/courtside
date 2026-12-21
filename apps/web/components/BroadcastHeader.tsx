'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";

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

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header className="bg-[#0A0A0C] border-b border-outline sticky top-0 z-30">
      <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl h-16 flex items-center justify-between gap-gutter-md">
        {/* Brand Lockup */}
        <Link
          href="/"
          className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary shrink-0"
        >
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="material-symbols-outlined text-primary text-[26px] leading-none">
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

        {/* Primary Nav */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-gutter-lg">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`py-5 text-label-md uppercase font-label tracking-wider border-b-2 transition-colors duration-state-change whitespace-nowrap ${
                  active
                    ? "text-primary border-primary"
                    : "text-on-surface-muted border-transparent hover:text-on-surface"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Slot */}
        <div className="flex items-center gap-gutter-md shrink-0">
          {rightSlot ?? (
            <Link
              href="/auction"
              className="inline-flex items-center justify-center gap-1.5 bg-primary text-on-primary px-gutter-md py-2 rounded-sm uppercase tracking-wider font-label text-label-md font-bold transition-colors duration-state-change hover:bg-burnt-orange hover:text-on-primary-container whitespace-nowrap"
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
