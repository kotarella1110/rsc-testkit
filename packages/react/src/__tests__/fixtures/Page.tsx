import { getCount } from "./data.ts";
import { Counter } from "./Counter.tsx";

async function Badge() {
  const { calls } = await getCount("a");
  return <p>calls: {calls}</p>;
}

export async function Page({ title }: { title: string }) {
  const { value } = await getCount("a");
  return (
    <main>
      <h1>{title}</h1>
      <Badge />
      <Counter initial={value} />
    </main>
  );
}
