"use client";

import { useSearchParams } from "next/navigation";
import { parseAsInteger, parseAsString, useQueryState } from "nuqs";

export function SearchFilters() {
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  // Changing the page needs new server data, so it goes through the router
  const [page, setPage] = useQueryState(
    "page",
    parseAsInteger.withDefault(1).withOptions({ shallow: false }),
  );
  const nextSearchParams = useSearchParams();
  return (
    <section>
      <p>
        Client: {q || "everything"}, page {page}
      </p>
      <p>useSearchParams: {nextSearchParams.toString() || "(empty)"}</p>
      <button onClick={() => void setQ("react")}>Search react</button>
      <button onClick={() => void setPage(page + 1)}>Next page</button>
    </section>
  );
}
