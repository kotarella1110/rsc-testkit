import { cookies } from "next/headers";
import { forbidden, unauthorized } from "next/navigation";

export default async function AdminPage() {
  const role = (await cookies()).get("role")?.value;
  if (!role) unauthorized();
  if (role !== "admin") forbidden();
  return <h1>Admin</h1>;
}
