import { createRequire } from "node:module";
import { expect, test } from "vitest";
import { nextIsAtLeast } from "./__tests__/nextVersion.ts";

// Every public Next.js API the adapter either supports or declares out of scope. A new API fails this test until it is classified and the tables of docs/next/api-support.md are updated
const require = createRequire(import.meta.url);

const PUBLIC_APIS: Record<string, string[]> = {
  "next/navigation": [
    "ReadonlyURLSearchParams",
    "RedirectType",
    "ServerInsertedHTMLContext",
    "forbidden",
    "notFound",
    "permanentRedirect",
    "redirect",
    "unauthorized",
    "unstable_isUnrecognizedActionError",
    "unstable_rethrow",
    "useParams",
    "usePathname",
    "useRouter",
    "useSearchParams",
    "useSelectedLayoutSegment",
    "useSelectedLayoutSegments",
    "useServerInsertedHTML",
  ],
  "next/headers": ["cookies", "draftMode", "headers"],
  "next/server": [
    "ImageResponse",
    "NextRequest",
    "NextResponse",
    "URLPattern",
    "after",
    "connection",
    "userAgent",
    "userAgentFromString",
  ],
  "next/cache": [
    "cacheLife",
    "cacheTag",
    "io",
    "navigation",
    "prefetch",
    "refresh",
    "revalidatePath",
    "revalidateTag",
    "unstable_cache",
    "unstable_cacheLife",
    "unstable_cacheTag",
    "unstable_noStore",
    "updateTag",
  ],
  "next/link": ["$$typeof", "default", "render", "useLinkStatus"],
  "next/error": ["catchError", "default", "displayName", "getInitialProps", "origGetInitialProps"],
};

// The APIs added after the lowest Next.js version in the peer range
const ADDED_IN_16_4: Record<string, string[]> = { "next/cache": ["navigation", "prefetch"] };

test.each(Object.entries(PUBLIC_APIS))("keeps the export names of %s", (specifier, names) => {
  const added = nextIsAtLeast("16.4.0") ? [] : (ADDED_IN_16_4[specifier] ?? []);
  expect(Object.keys(require(specifier)).toSorted()).toEqual(
    names.filter((name) => !added.includes(name)),
  );
});
