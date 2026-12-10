import type { SearchParams } from "nuqs/server";
import { SearchFilters } from "../../components/SearchFilters.tsx";
import { searchParamsCache } from "./searchParams.ts";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { q, page } = searchParamsCache.parse(await searchParams);
  return (
    <main>
      <h1>
        Server: {q || "everything"}, page {page}
      </h1>
      <SearchFilters />
    </main>
  );
}
