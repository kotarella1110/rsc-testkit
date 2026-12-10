import { createRequire } from "node:module";
import { expect, test } from "vitest";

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

test.each(Object.entries(PUBLIC_APIS))("keeps the export names of %s", (specifier, names) => {
  expect(Object.keys(require(specifier)).toSorted()).toEqual(names);
});
