"use server";
import { File as NodeFile } from "node:buffer";
import { UPLOAD_URL } from "./uploadApi.ts";

async function describeFile(file: FormDataEntryValue | null) {
  if (!(file instanceof File)) return `not a file: ${String(file)}`;
  const origin = file instanceof NodeFile ? "" : " (not Node's File)";
  return `${file.name} (${file.type}): ${await file.text()}${origin}`;
}

export async function uploadFile(file: File) {
  return describeFile(file);
}

export async function uploadFormData(form: FormData) {
  return describeFile(form.get("file"));
}

export async function forwardFile(file: File) {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch(UPLOAD_URL, { method: "POST", body });
  return response.text();
}
