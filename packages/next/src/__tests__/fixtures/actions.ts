"use server";
import { cookies, draftMode } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { refresh, revalidatePath, revalidateTag, updateTag } from "next/cache";
import { afterLog } from "./afterLog.ts";
import { submitGate } from "./submitGate.ts";

export async function setTheme(theme: string) {
  (await cookies()).set("theme", theme, { path: "/", httpOnly: true });
  return "set";
}

export async function deleteTheme() {
  (await cookies()).delete("theme");
  return "deleted";
}

export async function readOnly() {
  return (await cookies()).get("theme")?.value ?? "none";
}

export async function revalidate() {
  revalidatePath("/items");
  revalidatePath("/items/[id]", "page");
  revalidateTag("items", "max");
  return "revalidated";
}

export async function refreshPage() {
  refresh();
  return "refreshed";
}

export async function moveAway(): Promise<string> {
  redirect("/moved");
}

export async function moveAwayOnSubmit(): Promise<void> {
  redirect("/moved");
}

export async function moveAwayAfterRevalidate(): Promise<string> {
  revalidatePath("/items");
  redirect("/moved");
}

export async function moveRelative(): Promise<string> {
  redirect("edit");
}

export async function logAfter() {
  after(async () => {
    afterLog.push(`action:${(await cookies()).get("theme")?.value ?? "none"}`);
  });
  return "logged";
}

export async function failAfter() {
  after(() => {
    throw new Error("after failed");
  });
  return "scheduled";
}

export async function submit(form: FormData) {
  await new Promise<void>((resolve) => (submitGate.release = resolve));
  submitGate.submitted.push(form.get("text") as string);
}

export async function enableDraft() {
  (await draftMode()).enable();
  return "enabled";
}

export async function disableDraft() {
  (await draftMode()).disable();
  return "disabled";
}

export async function missing(): Promise<string> {
  notFound();
}

export async function fail(): Promise<string> {
  throw new Error("action failed");
}

export async function failOnSubmit(): Promise<void> {
  throw new Error("action failed");
}

export async function failAfterRevalidate(): Promise<string> {
  revalidatePath("/items");
  throw new Error("action failed");
}

export async function updateItems() {
  updateTag("items");
  return "updated";
}

// The Action returns before updateTag runs, and the Flight response stays open until the streamed promise settles
export async function updateItemsWhileResponding() {
  const streamed = new Promise<string>((resolve) =>
    setTimeout(() => {
      updateTag("items");
      resolve("updated");
    }),
  );
  return { streamed };
}

export async function saveTheme(form: FormData) {
  (await cookies()).set("theme", form.get("theme") as string, { path: "/" });
}
