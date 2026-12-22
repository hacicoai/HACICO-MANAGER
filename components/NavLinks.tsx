"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Báo cho thanh menu biết số thông báo chưa đọc vừa đổi (không cần tải lại trang) */
export const UNREAD_EVENT = "hacico:unread-notices";

type NavLink = { href: string; label: string; badge?: number };

export default function NavLinks({ links }: { links: NavLink[] }) {
  const path = usePathname();
  const fromServer = links.find((l) => l.badge !== undefined)?.badge ?? 0;
  const [unread, setUnread] = useState(fromServer);
  useEffect(() => setUnread(fromServer), [fromServer]);
  useEffect(() => {
    const on = (e: Event) => setUnread((e as CustomEvent<number>).detail);
    window.addEventListener(UNREAD_EVENT, on);
    return () => window.removeEventListener(UNREAD_EVENT, on);
  }, []);
  return (
    <nav>
      {links.map((l) => {
        const on = l.href === "/" ? path === "/" || path.startsWith("/tasks") : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={on ? "on" : ""}>
            {l.label}
            {l.badge !== undefined && unread > 0 && <b className="navbadge" aria-label={`${unread} chưa đọc`}>{unread > 99 ? "99+" : unread}</b>}
          </Link>
        );
      })}
    </nav>
  );
}
