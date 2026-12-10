"use server";

import { patchProfile } from "./profileApi.ts";

export async function rename(form: FormData) {
  await patchProfile(form.get("name") as string);
}
