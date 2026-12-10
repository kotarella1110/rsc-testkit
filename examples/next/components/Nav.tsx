"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>
        Home
      </Link>
      <Link href="/posts" aria-current={pathname.startsWith("/posts") ? "page" : undefined}>
        Posts
      </Link>
    </nav>
  );
}
