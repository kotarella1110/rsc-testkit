import "../unstable/pluginRscGlobals.ts";
import { setRequireModule } from "@vitejs/plugin-rsc/react/browser";
import { clientReferenceToSpecifier } from "../unstable/pluginRsc.ts";

const loading = new Set<Promise<unknown>>();

setRequireModule({
  load: (id: string) => {
    const imported = import(/* @vite-ignore */ clientReferenceToSpecifier(id));
    loading.add(imported);
    // The failure is thrown where the Flight response is read. Not handling it here would also report it as an unhandled rejection
    imported.then(
      () => loading.delete(imported),
      () => loading.delete(imported),
    );
    return imported;
  },
});

// Rendering while a Client Component is still loading makes it appear after act has returned
export async function waitForClientModules() {
  while (loading.size > 0) await Promise.allSettled(loading);
}
