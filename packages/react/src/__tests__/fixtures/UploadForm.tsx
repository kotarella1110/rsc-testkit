"use client";
import { useState, useTransition } from "react";
import { forwardFile, uploadFile, uploadFormData } from "./uploadActions.ts";

function textFile(text: string, name: string) {
  return new File([text], name, { type: "text/plain" });
}

function formDataWith(file: File) {
  const form = new FormData();
  form.append("file", file);
  return form;
}

export function UploadForm() {
  const [result, setResult] = useState("");
  const [, startTransition] = useTransition();
  const send = (action: () => Promise<string>) =>
    startTransition(async () => setResult(await action()));
  return (
    <>
      <button onClick={() => send(() => uploadFile(textFile("hello file", "note.txt")))}>
        upload file
      </button>
      <button
        onClick={() => send(() => uploadFormData(formDataWith(textFile("hello form", "form.txt"))))}
      >
        upload form data
      </button>
      <button onClick={() => send(() => forwardFile(textFile("hello api", "api.txt")))}>
        forward file
      </button>
      <form action={(form) => send(() => uploadFormData(form))}>
        <input type="file" name="file" aria-label="file" />
        <button>upload chosen file</button>
      </form>
      <output>{result}</output>
    </>
  );
}
