import { getRequestContext } from "@rsc-testkit/react/server";

export const PROFILE_URL = "https://api.example.com/profile";

declare module "@rsc-testkit/react" {
  interface RequestContext {
    session?: string;
  }
}

function headers() {
  const session = getRequestContext()?.session;
  return session ? { authorization: `Bearer ${session}` } : undefined;
}

export async function fetchProfile() {
  const response = await fetch(PROFILE_URL, { headers: headers() });
  if (!response.ok) throw new Error(`profile: ${response.status}`);
  return (await response.json()) as { name: string };
}

export async function patchProfile(name: string) {
  const response = await fetch(PROFILE_URL, {
    method: "PATCH",
    headers: { "content-type": "application/json", ...headers() },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(`rename: ${response.status}`);
}
