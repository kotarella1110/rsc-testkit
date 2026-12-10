import { Counter } from "./Counter.tsx";

export async function ProfileCard({ name, visits }: { name: string; visits: number }) {
  await Promise.resolve();
  return (
    <article>
      <h2>{name}</h2>
      <Counter initial={visits} />
    </article>
  );
}
