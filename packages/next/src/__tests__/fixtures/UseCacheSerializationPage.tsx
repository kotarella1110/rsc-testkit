import { cacheTag } from "next/cache";
import type { ReactNode } from "react";
import { saveTheme } from "./actions.ts";
import { ClientLabel } from "./ClientLabel.tsx";

class Point {
  x: number;
  constructor(x: number) {
    this.x = x;
  }
}

async function readPoint(point: Point) {
  "use cache";
  return point.x;
}

async function returnPoint() {
  "use cache";
  return new Point(1);
}

async function countItems(options: { items: string[]; at: Date }) {
  "use cache";
  options.items.push("added inside");
  return `${options.items.length} items at ${options.at.toISOString()}`;
}

async function CachedFrame({ children }: { children: ReactNode }) {
  "use cache";
  return <section aria-label="frame">{children}</section>;
}

async function CachedForm({ action }: { action: (form: FormData) => Promise<void> }) {
  "use cache";
  return (
    <form action={action}>
      <input type="hidden" name="theme" value="dark" />
      <button type="submit">Save</button>
    </form>
  );
}

async function cachedClientLabel() {
  "use cache";
  return <ClientLabel label="cached" />;
}

async function TaggedChild() {
  cacheTag("child");
  return <span>tagged child</span>;
}

async function cachedWithChild() {
  "use cache";
  return <TaggedChild />;
}

export async function ResultWithServerComponentPage() {
  return <p>{await cachedWithChild()}</p>;
}

export async function ReadArgumentPage() {
  return <p>{await readPoint(new Point(1))}</p>;
}

export async function ReadCapturedPage() {
  const point = new Point(2);
  async function readCaptured() {
    "use cache";
    return [point].map((captured) => captured.x).join();
  }
  return <p>{await readCaptured()}</p>;
}

export async function ReturnInstancePage() {
  return <p>{(await returnPoint()).x}</p>;
}

export async function CopiedArgumentsPage() {
  const options = { items: ["a"], at: new Date("2026-01-02T03:04:05.000Z") };
  const text = await countItems(options);
  return (
    <p>
      {text}; outside: {options.items.length} items
    </p>
  );
}

export async function PassThroughPage() {
  return (
    <main>
      <CachedFrame>
        <p>dynamic child</p>
      </CachedFrame>
      <CachedForm action={saveTheme} />
      {await cachedClientLabel()}
    </main>
  );
}
