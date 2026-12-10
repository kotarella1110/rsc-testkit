import type { Metadata, ResolvingMetadata, Viewport } from "next";
import { cookies } from "next/headers";

export async function generateMetadata(
  {
    params,
    searchParams,
  }: {
    params: Promise<{ slug: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const [{ slug }, { page }, resolved, cookieStore] = await Promise.all([
    params,
    searchParams,
    parent,
    cookies(),
  ]);
  return {
    title: `${slug} page ${String(page)}`,
    description: `${resolved.title?.absolute ?? "no parent"} for ${cookieStore.get("name")?.value ?? "guest"}`,
  };
}

export async function generateViewport({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Viewport> {
  return { themeColor: (await params).slug === "dark" ? "black" : "white" };
}
