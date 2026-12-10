import { fetchProfile } from "./profileApi.ts";
import { RenameForm } from "./RenameForm.tsx";

export async function ProfilePage() {
  const profile = await fetchProfile();
  return (
    <main>
      <p>name: {profile.name}</p>
      <RenameForm />
    </main>
  );
}
