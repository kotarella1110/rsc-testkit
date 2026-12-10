import { setupValue } from "./setupValue.ts";

export async function Greeting({ name }: { name: string }) {
  return (
    <p>
      {name}: {setupValue.greeting}
    </p>
  );
}
