import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { signOut } from "./actions.ts";

export default async function AccountPage() {
  const session = (await cookies()).get("session")?.value;
  if (!session) redirect("/login");
  const userAgent = (await headers()).get("user-agent") ?? "unknown";
  return (
    <main>
      <p>Signed in as {session}</p>
      <p>Browser: {userAgent}</p>
      <form action={signOut}>
        <button>Sign out</button>
      </form>
    </main>
  );
}
