"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav>
      {links.map((l) => {
        const on = l.href === "/" ? path === "/" || path.startsWith("/tasks") : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={on ? "on" : ""}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
