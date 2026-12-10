import type { ReactNode } from "react";
import { RouterProbe } from "./RouterProbe.tsx";

export async function SectionLayout({
  params,
  children,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
  children: ReactNode;
}) {
  return (
    <section>
      <p>layout params: {JSON.stringify(await params)}</p>
      <RouterProbe />
      {children}
    </section>
  );
}
