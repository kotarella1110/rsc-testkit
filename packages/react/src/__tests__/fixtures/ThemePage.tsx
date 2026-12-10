import { Counter } from "./Counter.tsx";
import { getTheme } from "./requestApi.ts";

export async function ThemePage({ checked }: { checked?: string }) {
  return (
    <>
      <p>theme: {await getTheme()}</p>
      {checked && <p>checked: {checked}</p>}
      <Counter initial={0} />
    </>
  );
}
