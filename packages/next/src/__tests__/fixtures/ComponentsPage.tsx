import Link from "next/link";
import Image from "next/image";
import { ClientComponents } from "./ClientComponents.tsx";
import { countRender } from "./renderCount.ts";

export function ComponentsPage() {
  return (
    <main>
      <p>renders: {countRender()}</p>
      <Link href="/from-server">server link</Link>
      <Image src="/photo.png" width={100} height={50} alt="photo" />
      <ClientComponents />
    </main>
  );
}
