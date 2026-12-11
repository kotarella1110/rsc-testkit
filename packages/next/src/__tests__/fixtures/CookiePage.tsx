import { cookies } from "next/headers";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { forbidden, unauthorized } from "next/navigation";
import { ActionButton } from "./ActionButton.tsx";
import {
  deleteTheme,
  fail,
  failAfter,
  failAfterRevalidate,
  missing,
  logAfter,
  moveAway,
  moveAwayAfterRevalidate,
  readOnly,
  refreshPage,
  revalidate,
  setTheme,
} from "./actions.ts";
import { afterLog } from "./afterLog.ts";
import { countRender } from "./renderCount.ts";

export async function CookiePage({
  mode,
}: {
  mode?: "set" | "revalidate" | "after" | "forbidden" | "unauthorized";
}) {
  const cookieStore = await cookies();
  if (mode === "set") cookieStore.set("theme", "light");
  if (mode === "revalidate") revalidatePath("/items");
  if (mode === "forbidden") forbidden();
  if (mode === "unauthorized") unauthorized();
  if (mode === "after") {
    after(() => {
      afterLog.push("render");
    });
  }
  const renders = countRender();
  return (
    <main>
      <p>theme: {cookieStore.get("theme")?.value ?? "none"}</p>
      <p>renders: {renders}</p>
      <ActionButton label="set" action={setTheme.bind(null, "dark")} />
      <ActionButton label="delete" action={deleteTheme} />
      <ActionButton label="read" action={readOnly} />
      <ActionButton label="revalidate" action={revalidate} />
      <ActionButton label="refresh" action={refreshPage} />
      <ActionButton label="redirect" action={moveAway} />
      <ActionButton label="redirect after revalidate" action={moveAwayAfterRevalidate} />
      <ActionButton label="after" action={logAfter} />
      <ActionButton label="fail after" action={failAfter} />
      <ActionButton label="not found" action={missing} />
      <ActionButton label="fail" action={fail} />
      <ActionButton label="fail after revalidate" action={failAfterRevalidate} />
    </main>
  );
}
