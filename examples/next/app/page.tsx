import Link from "next/link";
import { Extras } from "../components/Extras.tsx";

export default function HomePage() {
  return (
    <main>
      <h1>{process.env.SITE_NAME}</h1>
      <Link href="/posts">All posts</Link>
      <Extras />
    </main>
  );
}
