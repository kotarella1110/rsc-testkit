"use server";

import { revalidatePath, updateTag } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { logEvent } from "../../../lib/api.ts";

export async function like(slug: string) {
  (await cookies()).set(`liked-${slug}`, "1", { path: "/" });
  revalidatePath(`/posts/${slug}`);
  after(() => logEvent(`liked ${slug}`));
}

export async function unlike(slug: string) {
  (await cookies()).delete(`liked-${slug}`);
  revalidatePath(`/posts/${slug}`);
}

export async function refreshPosts() {
  updateTag("posts");
}
