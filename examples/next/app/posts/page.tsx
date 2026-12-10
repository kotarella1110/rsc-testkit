import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "../../components/SearchBox.tsx";
import { fetchPosts } from "../../lib/api.ts";
import { refreshPosts } from "./[slug]/actions.ts";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = await searchParams;
  return { title: typeof q === "string" ? `Posts about ${q}` : "All posts" };
}

export default async function PostsPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.toLowerCase() : "";
  const posts = (await fetchPosts()).filter((post) => post.title.toLowerCase().includes(query));
  return (
    <main>
      <h1>Posts</h1>
      <SearchBox />
      <ul>
        {posts.map((post) => (
          <li key={post.slug}>
            <Link href={`/posts/${post.slug}`}>{post.title}</Link>
          </li>
        ))}
      </ul>
      <form action={refreshPosts}>
        <button>Reload posts</button>
      </form>
    </main>
  );
}
