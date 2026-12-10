import { ActionButton } from "./ActionButton.tsx";
import { moveRelative } from "./actions.ts";
import { RouterProbe } from "./RouterProbe.tsx";

export async function RoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const { tag } = await searchParams;
  return (
    <main>
      <p>prop slug: {slug}</p>
      <p>prop tag: {JSON.stringify(tag ?? null)}</p>
      <RouterProbe />
      <ActionButton label="redirect relative" action={moveRelative} />
    </main>
  );
}
