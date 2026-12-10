import { Blob as NodeBlob, File as NodeFile } from "node:buffer";
import { globalKey } from "../shared/constants.ts";
import { isOnServer } from "../shared/serverScope.ts";

// Vitest's jsdom environment replaces these with jsdom's, while fetch, Request and Response stay Node's (Request is
// wrapped by Vitest). Server code that builds a FormData for fetch would then hand Node's fetch a class it cannot read,
// and even Node's FormData wraps a Blob with whichever File is global at that moment.
// Replacing the globals only while server work runs leaves React DOM and user-event on the test side with jsdom's
export const SERVER_GLOBAL_KEYS = ["FormData", "File", "Blob"] as const;
type Key = (typeof SERVER_GLOBAL_KEYS)[number];

// With isolate: false this module can be evaluated again in the same environment, so the mark must outlive it
const INSTALLED = globalKey("serverGlobal");

// Node exposes its FormData only as a global, which the environment has already replaced. Response is still Node's
// under Vitest's jsdom environment; under an environment that replaces it too, the server side keeps the test side's classes
async function nodeFormData() {
  const formData: object = await new Response(new URLSearchParams()).formData();
  return formData instanceof globalThis.FormData
    ? undefined
    : (formData.constructor as typeof FormData);
}

// Typed with function properties: the accessors are taken off the descriptor and called on globalThis later
type GlobalDescriptor = {
  configurable?: boolean;
  enumerable?: boolean;
  value?: unknown;
  get?: () => unknown;
  set?: (value: unknown) => void;
};

export async function installServerGlobals() {
  if (globalThis.Blob === NodeBlob) return;
  const NodeFormData = await nodeFormData();
  if (!NodeFormData) return;
  const node: Record<Key, unknown> = { FormData: NodeFormData, File: NodeFile, Blob: NodeBlob };
  for (const key of SERVER_GLOBAL_KEYS) {
    const testSide: GlobalDescriptor | undefined = Object.getOwnPropertyDescriptor(globalThis, key);
    if (!testSide?.configurable || (testSide.get && INSTALLED in testSide.get)) continue;
    let assigned = testSide.get ? undefined : { value: testSide.value };
    const get = Object.assign(
      () => {
        if (isOnServer()) return node[key];
        return assigned ? assigned.value : testSide.get!.call(globalThis);
      },
      { [INSTALLED]: true },
    );
    Object.defineProperty(globalThis, key, {
      configurable: true,
      enumerable: testSide.enumerable,
      get,
      set(value: unknown) {
        if (testSide.set) testSide.set.call(globalThis, value);
        else assigned = { value };
      },
    });
  }
}
