"use client";

import { useFormStatus } from "react-dom";
import { like, unlike } from "../app/posts/[slug]/actions.ts";

function Submit({ liked }: { liked: boolean }) {
  const { pending } = useFormStatus();
  if (pending) return <button disabled>Saving...</button>;
  return <button>{liked ? "Unlike" : "Like"}</button>;
}

export function LikeButton({ slug, liked }: { slug: string; liked: boolean }) {
  return (
    <form action={(liked ? unlike : like).bind(null, slug)}>
      <Submit liked={liked} />
    </form>
  );
}
