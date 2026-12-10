import fs from "node:fs";
import { performance } from "node:perf_hooks";

const target = process.env.RSC_TESTKIT_PROFILE;

export type RenderPhase = "prepared" | "loaded" | "flight" | "client";

export type RenderProfile = {
  mark(phase: RenderPhase): void;
  end(): void;
};

const disabled: RenderProfile = { mark() {}, end() {} };

function now() {
  return performance.timeOrigin + performance.now();
}

export function startRenderProfile(detail: Record<string, unknown>): RenderProfile {
  if (!target) return disabled;
  const marks: Record<string, number> = { start: now() };
  return {
    mark(phase) {
      marks[phase] ??= now();
    },
    // Written after every phase is measured so the write itself is not counted
    end() {
      marks.end = now();
      fs.appendFileSync(
        target,
        `${JSON.stringify({ type: "render", pid: process.pid, ...detail, marks })}\n`,
      );
    },
  };
}
