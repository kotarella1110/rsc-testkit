import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Avatar } from "../../../components/Avatar.tsx";
import { LikeButton } from "../../../components/LikeButton.tsx";
import { fetchPost } from "../../../lib/api.ts";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await fetchPost((await params).slug);
  return post ? { title: post.title, authors: [{ name: post.author.name }] } : {};
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = await fetchPost(slug);
  if (!post) notFound();
  const liked = (await cookies()).get(`liked-${slug}`)?.value === "1";
  return (
    <article>
      <h1>{post.title}</h1>
      <Avatar name={post.author.name} src={post.author.avatar} />
      <p>{post.body}</p>
      <LikeButton slug={slug} liked={liked} />
    </article>
  );
}
