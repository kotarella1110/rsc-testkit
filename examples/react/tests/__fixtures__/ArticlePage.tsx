import { ShareButton } from "./ShareButton.tsx";

export async function ArticlePage({ slug }: { slug: string }) {
  const title = await Promise.resolve(`Article ${slug}`);
  return (
    <article>
      <h1>{title}</h1>
      <ShareButton slug={slug} />
    </article>
  );
}
