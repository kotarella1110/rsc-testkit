import { Suspense } from "react";

async function Slow() {
  await new Promise((r) => setTimeout(r, 100));
  return <p>slow done</p>;
}

export async function SlowPage() {
  return (
    <main>
      <h1>fast</h1>
      <Suspense fallback={<p>loading slow</p>}>
        <Slow />
      </Suspense>
    </main>
  );
}
