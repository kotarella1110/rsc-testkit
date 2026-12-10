import { headers } from "next/headers";
import { notFound, permanentRedirect, unstable_rethrow } from "next/navigation";
import { connection, userAgent } from "next/server";
import { unstable_noStore } from "next/cache";
import { SubmitForm } from "./SubmitForm.tsx";
import { submit } from "./actions.ts";

export async function ApiPage({ mode }: { mode?: "permanentRedirect" | "rethrow" | "swallow" }) {
  if (mode === "permanentRedirect") permanentRedirect("/items/permanent");
  if (mode === "rethrow" || mode === "swallow") {
    try {
      notFound();
    } catch (error) {
      if (mode === "rethrow") unstable_rethrow(error);
    }
  }
  unstable_noStore();
  await connection();
  const { browser } = userAgent({ headers: await headers() });
  return (
    <main>
      <p>browser: {browser.name ?? "unknown"}</p>
      <SubmitForm action={submit} />
    </main>
  );
}
