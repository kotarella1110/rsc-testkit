import "server-only";
import { unstable_cache } from "next/cache";

export const API = "https://api.example.com";

export type Post = {
  slug: string;
  title: string;
  body: string;
  author: { name: string; avatar: string };
};

export const fetchPosts = unstable_cache(
  async () => {
    const response = await fetch(`${API}/posts`);
    if (!response.ok) throw new Error(`posts: ${response.status}`);
    return (await response.json()) as Post[];
  },
  ["posts"],
  { tags: ["posts"] },
);

export async function fetchPost(slug: string) {
  const response = await fetch(`${API}/posts/${encodeURIComponent(slug)}`);
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`post: ${response.status}`);
  return (await response.json()) as Post;
}

export async function logEvent(event: string) {
  await fetch(`${API}/events`, { method: "POST", body: JSON.stringify({ event }) });
}
