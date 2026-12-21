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
    <header className="bg-surface-container-lowest border-b border-outline sticky top-0 z-30">
      <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl h-16 flex items-center justify-between gap-gutter-md">
        <Link
          href="/"
          className="flex items-center gap-gutter-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary shrink-0"
        >
          <span className="w-2 h-6 bg-primary inline-block" aria-hidden="true" />
          <span className="font-headline text-headline-md text-on-surface tracking-wider sm:hidden">
            IBL
          </span>
          <span className="hidden sm:inline font-headline text-headline-sm lg:text-headline-md text-on-surface tracking-wider whitespace-nowrap">
            INTRA BASKETBALL LEAGUE
          </span>
          <span className="hidden xl:inline-block text-label-sm text-on-surface-muted uppercase border-l border-outline pl-gutter-sm whitespace-nowrap">
            {subtitle}
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-gutter-lg">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`py-5 text-label-lg uppercase font-label border-b-2 transition-colors duration-state-change ${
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

        <div className="flex items-center gap-gutter-md shrink-0">
          {rightSlot ?? (
            <Link
              href="/auction"
              className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-md py-2.5 rounded-sm uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-burnt-orange hover:text-on-primary-container"
            >
              ENTER AUCTION
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
