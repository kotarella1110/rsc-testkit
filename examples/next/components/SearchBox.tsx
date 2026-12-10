"use client";

import Form from "next/form";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";

export function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const params = useParams();
  const query = searchParams.toString();
  return (
    <div>
      <p>
        Showing {pathname}
        {query ? `?${query}` : ""} with params {JSON.stringify(params)}
      </p>
      <Form action="/posts">
        <input name="q" aria-label="Search" defaultValue={searchParams.get("q") ?? ""} />
        <button>Search</button>
      </Form>
      <button onClick={() => router.push("/posts?q=next")}>Posts about Next</button>
      <button onClick={() => router.replace("/posts")}>Clear search</button>
      <button onClick={() => router.refresh()}>Refresh</button>
    </div>
  );
}
