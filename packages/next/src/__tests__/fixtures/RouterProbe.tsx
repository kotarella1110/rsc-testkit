"use client";
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
  useSelectedLayoutSegment,
  useSelectedLayoutSegments,
} from "next/navigation";

export function RouterProbe() {
  const router = useRouter();
  return (
    <section>
      <p>pathname: {usePathname()}</p>
      <p>search: {useSearchParams().toString() || "empty"}</p>
      <p>tags: {JSON.stringify(useSearchParams().getAll("tag"))}</p>
      <p>params: {JSON.stringify(useParams())}</p>
      <p>segments: {JSON.stringify(useSelectedLayoutSegments())}</p>
      <p>segment: {String(useSelectedLayoutSegment())}</p>
      <button onClick={() => router.push("/items?page=2#top")}>push</button>
      <button onClick={() => router.replace("/items", { scroll: false })}>replace</button>
      <button onClick={() => router.push("?page=3")}>push relative</button>
      <button onClick={() => router.refresh()}>refresh</button>
      <button onClick={() => router.prefetch("/items")}>prefetch</button>
    </section>
  );
}
