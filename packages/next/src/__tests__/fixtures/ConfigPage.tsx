import { draftMode } from "next/headers";
import { cacheLife } from "next/cache";
import { ActionButton } from "./ActionButton.tsx";
import { ClientGreeting } from "./ClientGreeting.tsx";
import { disableDraft, enableDraft } from "./actions.ts";

export async function ConfigPage({ mode }: { mode?: "cacheLife" }) {
  if (mode === "cacheLife") cacheLife("hours");
  const { isEnabled } = await draftMode();
  return (
    <main>
      <p>server: {process.env.CONFIG_GREETING}</p>
      <ClientGreeting />
      <p>draft: {isEnabled ? "on" : "off"}</p>
      <ActionButton label="enable draft" action={enableDraft} />
      <ActionButton label="disable draft" action={disableDraft} />
    </main>
  );
}
