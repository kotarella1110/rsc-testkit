/// <reference types="@vitejs/plugin-rsc/types" />

export async function ViteRscPage() {
  const target = await import.meta.viteRsc.import<typeof import("./viteRscTarget.ts")>(
    "./viteRscTarget.ts",
    { environment: "rsc" },
  );
  return <p>{target.loadedFrom}</p>;
}
