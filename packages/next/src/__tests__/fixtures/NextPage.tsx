import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

export async function NextPage({ id }: { id: string }) {
  if (id === "missing") notFound();
  if (id === "moved") redirect("/items/new;id");
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  return (
    <dl>
      <dt>session</dt>
      <dd>{cookieStore.get("session")?.value ?? "none"}</dd>
      <dt>cookie header</dt>
      <dd>{cookieStore.toString() || "empty"}</dd>
      <dt>user agent</dt>
      <dd>{headerList.get("user-agent") ?? "none"}</dd>
    </dl>
  );
}
