import { cacheLife, cacheTag } from "next/cache";
import { cookies } from "next/headers";
import { draftMode } from "next/headers";
import { cacheSource } from "./cacheSource.ts";
import { loadGreeting } from "./cachedModule.ts";

async function loadMessage() {
  "use cache";
  cacheTag("messages");
  cacheLife("short");
  return `message v${++cacheSource.version}`;
}

async function readTheme() {
  "use cache";
  return (await cookies()).get("theme")?.value ?? "none";
}

async function readPrivateTheme() {
  "use cache: private";
  return (await cookies()).get("theme")?.value ?? "none";
}

async function readDraftMode() {
  "use cache";
  return (await draftMode()).isEnabled;
}

async function loadLabel() {
  "use cache";
  cacheTag("labels");
  return "label";
}

async function loadSummary() {
  "use cache";
  cacheTag("summary");
  return `${await loadLabel()} and ${await loadMessage()}`;
}

const loadAnonymous = [
  async () => {
    "use cache";
    return "anonymous";
  },
][0];

export async function UseCachePage() {
  return (
    <main>
      <p>{await loadMessage()}</p>
      <p>{await loadGreeting("Ada")}</p>
      <p>draft mode: {String(await readDraftMode())}</p>
      <p>private theme: {await readPrivateTheme()}</p>
    </main>
  );
}

export async function NestedCachePage() {
  return (
    <main>
      <p>{await loadSummary()}</p>
      <p>{await loadAnonymous()}</p>
    </main>
  );
}

export async function CookiesInCachePage() {
  return <p>{await readTheme()}</p>;
}
