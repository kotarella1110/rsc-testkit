"use server";

import * as db from "./db.ts";
import { savePreferredCity } from "./weatherApi.ts";

export async function postMessage(_previous: string, form: FormData) {
  const text = ((form.get("text") as string | null) ?? "").trim();
  if (!text) return "Write a message first";
  await db.addMessage(text);
  return `Posted "${text}"`;
}

export async function like(id: number) {
  return db.likeMessage(id);
}

export async function remove(id: number) {
  await db.deleteMessage(id);
}

export async function changeCity(form: FormData) {
  await savePreferredCity(form.get("city") as string);
}
