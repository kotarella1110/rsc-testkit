import { Counter } from "./Counter.tsx";

export async function BadProps() {
  // @ts-expect-error functions cannot be passed to a Client Component
  return <Counter initial={1} onChange={() => {}} />;
}
