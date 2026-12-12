import { unstable_cache } from "next/cache";
import { ActionButton } from "./ActionButton.tsx";
import { readOnly, revalidate, updateItems, updateItemsWhileResponding } from "./actions.ts";
import { cacheSource } from "./cacheSource.ts";
import { StreamedActionButton } from "./StreamedActionButton.tsx";

const loadItems = unstable_cache(async () => `items v${++cacheSource.version}`, ["items"], {
  tags: ["items"],
});

export async function CachePage() {
  return (
    <main>
      <p>{await loadItems()}</p>
      <ActionButton label="revalidate" action={revalidate} />
      <ActionButton label="read" action={readOnly} />
      <ActionButton label="update" action={updateItems} />
      <StreamedActionButton label="update while responding" action={updateItemsWhileResponding} />
    </main>
  );
}
