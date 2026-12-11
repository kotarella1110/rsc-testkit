import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Next.js 16.4 keeps each AsyncLocalStorage on globalThis, keyed by its version, so the rsc-side copy of next and the
// one loaded here share them. Next.js 16.3 creates them in modules of their own, so on the rsc side those modules are
// replaced with the instances loaded here
const ASYNC_STORAGE_INSTANCE =
  /next\/dist\/(?:esm\/)?(server\/app-render\/([\w-]+-async-storage)-instance)\.js$/;

let sharedThroughGlobal: boolean | undefined;

function sharesAsyncStorageThroughGlobal() {
  return (sharedThroughGlobal ??=
    "getOrCreateGlobalAsyncLocalStorage" in
    require("next/dist/server/app-render/async-local-storage"));
}

// The export of each instance module is named after its file: work-unit-async-storage-instance.js exports workUnitAsyncStorageInstance
export function asyncStorageInstanceExport(file: string) {
  const match = ASYNC_STORAGE_INSTANCE.exec(file);
  if (!match) return undefined;
  const name = `${match[2]}-instance`.replace(/-(\w)/g, (_, letter: string) =>
    letter.toUpperCase(),
  );
  return { file: require.resolve(`next/dist/${match[1]}`), name };
}

// The module that stands in for an instance module on the rsc side, or undefined when the rsc side can load its own
export function sharedAsyncStorageInstanceModule(id: string) {
  if (sharesAsyncStorageThroughGlobal()) return undefined;
  const instance = asyncStorageInstanceExport(id.split("?")[0]);
  if (!instance) return undefined;
  return [
    'import { createRequire } from "node:module";',
    `export const ${instance.name} = createRequire(import.meta.url)(${JSON.stringify(instance.file)}).${instance.name};`,
    "",
  ].join("\n");
}
