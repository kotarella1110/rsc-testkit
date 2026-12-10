import { countRender } from "./store.ts";

export async function Counted({ label }: { label: string }) {
  const count = countRender();
  return (
    <p>
      {label}: {count}
    </p>
  );
}
