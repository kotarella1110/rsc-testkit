import { draftMode } from "next/headers";
import { enablePreview } from "./actions.ts";

export default async function PreviewPage() {
  const { isEnabled } = await draftMode();
  return (
    <main>
      <p>Draft mode: {isEnabled ? "on" : "off"}</p>
      <form action={enablePreview}>
        <button>Preview drafts</button>
      </form>
    </main>
  );
}
