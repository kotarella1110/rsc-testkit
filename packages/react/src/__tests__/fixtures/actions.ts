"use server";
import { store } from "./store.ts";

export async function addMessage(text: string) {
  if (!text) throw new Error("Cannot send an empty message");
  store.messages.push(text);
  return store.messages.length;
}
