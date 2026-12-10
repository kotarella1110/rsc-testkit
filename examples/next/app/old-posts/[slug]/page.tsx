import { permanentRedirect } from "next/navigation";

export default async function OldPostPage({ params }: { params: Promise<{ slug: string }> }) {
  return permanentRedirect(`/posts/${(await params).slug}`);
}
