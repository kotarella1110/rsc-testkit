export async function SlowRoot() {
  await new Promise((r) => setTimeout(r, 100));
  return <p>root done</p>;
}
