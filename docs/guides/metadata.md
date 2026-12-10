# generateMetadata and generateViewport

`generateMetadata` and `generateViewport` are not components, so `@rsc-testkit/next/metadata` provides server components that call them with the props you spread and print the result as JSON: `MetadataOf` in `data-testid="metadata"` and `ViewportOf` in `data-testid="viewport"`. Import them with `{ env: "react-server" }`.

```tsx
import { renderServer, screen } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import { MetadataOf, ViewportOf } from "@rsc-testkit/next/metadata" with { env: "react-server" };
import { generateMetadata, generateViewport } from "./app/posts/[slug]/page" with {
  env: "react-server",
};

const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
await renderServer(<MetadataOf generate={generateMetadata} {...pageProps} />, { request });
expect(JSON.parse(screen.getByTestId("metadata").textContent)).toEqual({ title: "Hello" });

await renderServer(<ViewportOf generate={generateViewport} {...pageProps} />, { request });
expect(JSON.parse(screen.getByTestId("viewport").textContent)).toEqual({ themeColor: "white" });
```

- `parent` is given to the function as its second argument, a Promise of that value (`{}` by default): `<MetadataOf generate={generateMetadata} parent={{ title: { absolute: "Blog", template: null } }} {...pageProps} />`
- Spread `layoutProps` for the `generateMetadata` of a layout
- The result is printed as `generateMetadata` returns it. Merging it with the parent segments, as Next.js does for the `<head>`, is not done
- `cookies()` and `headers()` read the request, as in the page
