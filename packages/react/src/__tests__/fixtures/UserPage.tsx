import { getUser } from "./db.ts";
import { getTheme } from "./requestApi.ts";

export async function UserPage() {
  const [user, theme] = await Promise.all([getUser(), getTheme()]);
  return (
    <p>
      user: {user.name} / theme: {theme}
    </p>
  );
}
