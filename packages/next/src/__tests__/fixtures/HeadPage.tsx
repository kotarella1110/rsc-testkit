import Head from "next/head";
import { ClientHead } from "./ClientHead.tsx";

export function HeadPage() {
  return (
    <main>
      <Head>
        <title>server head</title>
      </Head>
      <p>server body</p>
      <ClientHead />
    </main>
  );
}
