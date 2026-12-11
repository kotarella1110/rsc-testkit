// Only the digest of these errors reaches the test side through Flight. The server side reads it with the same function so the
// two sides cannot disagree. The checks follow isRedirectError and isHTTPAccessFallbackError of Next.js (see nextDigest.test.ts)
const REDIRECT = "NEXT_REDIRECT";
const HTTP_ERROR = "NEXT_HTTP_ERROR_FALLBACK";
const REDIRECT_STATUSES = [303, 307, 308] as const;
const HTTP_STATUSES = [401, 403, 404] as const;

export type NextDigest =
  | {
      kind: "redirect";
      type: "push" | "replace";
      url: string;
      status: (typeof REDIRECT_STATUSES)[number];
      digest: string;
    }
  | { kind: "http"; status: (typeof HTTP_STATUSES)[number]; digest: string };

function isOneOf<T extends number>(values: readonly T[], value: number): value is T {
  return (values as readonly number[]).includes(value);
}

export function parseNextDigest(error: unknown): NextDigest | undefined {
  if (!error || typeof error !== "object" || !("digest" in error)) return undefined;
  const { digest } = error;
  if (typeof digest !== "string") return undefined;
  const parts = digest.split(";");
  if (parts[0] === REDIRECT) {
    const type = parts[1];
    // The URL can contain ";", so the code and the type are cut from the front, the status and the empty tail from the end,
    // and the rest is the URL
    const status = Number(parts.at(-2));
    if ((type !== "push" && type !== "replace") || !isOneOf(REDIRECT_STATUSES, status))
      return undefined;
    return { kind: "redirect", type, url: parts.slice(2, -2).join(";"), status, digest };
  }
  if (parts[0] === HTTP_ERROR) {
    const status = Number(parts[1]);
    if (!isOneOf(HTTP_STATUSES, status)) return undefined;
    return { kind: "http", status, digest };
  }
  return undefined;
}
