import { RouterProbe } from "./RouterProbe.tsx";
import { countRender } from "./renderCount.ts";

export function RouterPage() {
  return (
    <main>
      <p>renders: {countRender()}</p>
      <RouterProbe />
    </main>
  );
}
