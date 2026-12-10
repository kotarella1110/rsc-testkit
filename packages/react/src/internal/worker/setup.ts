// Install the plugin-rsc runtime globals even when a test file imports Next.js modules such as next/link first
import "../unstable/pluginRscGlobals.ts";
import { afterAll, afterEach, beforeAll } from "vitest";
import { cleanup } from "@testing-library/react";
import { installServerGlobals } from "../unstable/serverGlobals.ts";
import { abandonPendingRenders } from "./renderServer.tsx";
import { getProvided, state } from "./state.ts";
import { endFile, endUnit, preloadServerModules } from "./unit.ts";

await installServerGlobals();

// RTL registers its afterEach only on first import, so with isolate: false later files would not be cleaned up
afterEach(() => {
  abandonPendingRenders();
  cleanup();
  if (getProvided().serverIsolation === "test") endUnit();
});

beforeAll(async () => {
  // A failure here is reported again by the renderServer() that needs the modules
  if (state.serverComponentsRequested) await preloadServerModules().catch(() => {});
});

afterAll(() => endFile());
