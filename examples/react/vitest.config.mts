import react from "@vitejs/plugin-react";
import { rscTestkit } from "@rsc-testkit/react/plugin";
import { defineConfig } from "vitest/config";

// The app's vite.config.ts is not reused: rscTestkit() sets up @vitejs/plugin-rsc for the server side itself
export default defineConfig({
  plugins: [react(), rscTestkit()],
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.tsx"],
    setupFiles: ["tests/setup.ts"],
    env: { WEATHER_API_KEY: "test-key" },
  },
});
