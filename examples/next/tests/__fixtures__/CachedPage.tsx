import { cacheLife, cacheTag } from "next/cache";
import { cookies } from "next/headers";
import { refreshPosts } from "../../app/posts/[slug]/actions.ts";
import { API, type Post } from "../../lib/api.ts";

async function latestPosts() {
  "use cache";
  cacheTag("posts");
  cacheLife("hours");
  const response = await fetch(`${API}/posts`);
  return (await response.json()) as Post[];
}

async function postCountLabel(count: number, format: Intl.NumberFormat) {
  "use cache";
  return `${format.format(count)} posts`;
}

async function greetingFromCookie() {
  "use cache";
  return `Hello, ${(await cookies()).get("name")?.value ?? "guest"}`;
}

export async function LatestPostsPage() {
  const posts = await latestPosts();
  return (
    <main>
      <ul>
        {posts.map((post) => (
          <li key={post.slug}>{post.title}</li>
        ))}
      </ul>
      <form action={refreshPosts}>
        <button>Reload posts</button>
      </form>
    </main>
  );
}

export async function PostCountPage() {
  return <p>{await postCountLabel(2, new Intl.NumberFormat("en"))}</p>;
}

export async function CookieInCachePage() {
  return <p>{await greetingFromCookie()}</p>;
}
