"use client";
import { usePathname, useSearchParams } from "next/navigation";

export function ShallowUrl() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <div>
      <p>
        location: {pathname}?{searchParams.toString()}
      </p>
      <button onClick={() => window.history.replaceState(null, "", "?q=replaced")}>replace</button>
      <button onClick={() => window.history.pushState(null, "", "/other?q=pushed")}>push</button>
    </div>
  );
}
