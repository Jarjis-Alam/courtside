'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";

const MOBILE_NAV = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/auction", label: "Live", icon: "gavel" },
  { href: "/players", label: "Pool", icon: "groups" },
  { href: "/team", label: "Team", icon: "shield" },
  { href: "/admin", label: "Admin", icon: "tune" },
];

export default function MobileBottomNav() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav
      aria-label="Mobile Primary"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface-container-lowest border-t border-outline grid grid-cols-5 h-16"
    >
      {MOBILE_NAV.map((item) => {
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-col items-center justify-center gap-1 transition-colors duration-state-change ${
              active
                ? "text-primary border-t-2 border-primary"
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
