"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useEffect } from "react";

export const pageEffectLog: number[] = [];

// Updates the URL as nuqs does with shallow: false
export function PageNavigation({ page }: { page: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => {
    pageEffectLog.push(page);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- The effect runs for each URL the hooks hold
  }, [page, pathname, searchParams]);
  const next = () =>
    startTransition(() => {
      window.history.pushState(null, "", "?page=2");
      router.replace("?page=2", { scroll: false });
    });
  return (
    <div>
      <p>
        location: {pathname}?{searchParams.toString()}
      </p>
      <button onClick={next}>next page</button>
    </div>
  );
}
