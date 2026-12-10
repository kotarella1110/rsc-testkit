// Loading this module takes longer than the test that renders it is allowed to run
await new Promise((resolve) => setTimeout(resolve, 400));

export function SlowToLoadPage() {
  return <p>slow page</p>;
}
