# @rsc-testkit/next

[English](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/next/README.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-dark.svg">
    <img alt="rsc-testkit" src="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-light.svg" width="360">
  </picture>
</p>

<p align="center"><strong>Server Components を、ブラウザなしでインテグレーションテストする。</strong></p>

> [!WARNING]
> experimental。対応するのは Next 16（16.3 以降）。Next の公開していない作りに頼るので、Next の新しいマイナーの版で壊れ、このパッケージの版が追いつくまで動かないことがある。0.x の間はマイナーの版で壊れうる。

[`@rsc-testkit/react`](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/react/README.ja.md) のアダプタで、Next.js（App Router）の Server Component・Client Component・Server Action を 1 つずつテストする。`cookies()`・`headers()`・`next/cache`・navigation のフックなどは、差し替えではなく Next 自身の実装で動かす。

組み上がったページ、HTTP、ブラウザ、ビルドに関わることは、E2E テストと `next build` に任せる（[What it checks](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/scope.md)、英語）。

## インストール

```sh
npm install --save-dev @rsc-testkit/react @rsc-testkit/next
```

peer の依存は `@rsc-testkit/react`・`next`（`^16.3.0`）・`react`（`^19.1.0`）・`vitest`（[試した版](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)、英語）。Node.js は `^24.0.0 || >=26.0.0`。Vitest でだけ使える。

## 設定

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { rscTestkit } from "@rsc-testkit/react/plugin";
import { nextAdapter } from "@rsc-testkit/next/plugin";

export default defineConfig({
  plugins: [react(), rscTestkit({ adapters: [nextAdapter()] })],
  test: {
    environment: "jsdom",
    // Like next dev, <Link> and router.prefetch() do not fetch prefetches
    env: { NODE_ENV: "development" },
  },
});
```

Vitest は `NODE_ENV` を `test` にし、Next の `<Link>` と `router.prefetch()` は `development` でないとプリフェッチを取りに行くので、`test.env` で設定する。`nextAdapter({ dir })` で next.config を探す場所を変える。詳細: [Supported Next.js APIs](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/api-support.md)（英語）。

## 例

```tsx
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getLastNextAction, routeRequest } from "@rsc-testkit/next";
import PostPage from "./app/posts/[slug]/page" with { env: "react-server" };

test("likes a post, and shows 404 for a missing one", async () => {
  const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
  await renderServer(<PostPage {...pageProps} />, { request });
  await userEvent.click(screen.getByRole("button", { name: "Like" }));
  expect(await screen.findByRole("button", { name: "Unlike" })).toBeInTheDocument();
  expect(getLastNextAction()?.revalidatedPaths).toEqual([{ path: "/posts/hello" }]);

  const missing = request.with({ url: "/posts/missing" });
  await expect(
    renderServer(<PostPage {...missing.pageProps} />, { request: missing }),
  ).rejects.toBeNotFound();
});
```

[`examples/next`](https://github.com/kotarella1110/rsc-testkit/tree/main/examples/next) は小さな App Router のアプリで、対応する API と制限を 1 つずつテストで示している。

## 使い方

### routeRequest と renderServer

`routeRequest(route, options)` は page のファイルの位置の route と URL を受け取る。Next 自身の route の照合で params を取り、同じ request の page の props を作るので、props・フック・`cookies()` が 1 つの URL を読む。

```tsx
const post = routeRequest("/(blog)/posts/[slug]", {
  url: "/posts/hello?page=2",
  cookies: { session: "ada" },
});
const view = await renderServer(<Page {...post.pageProps} />, { request: post });

const other = post.with({ url: "/posts/other" });
await view.rerender(<Page {...other.pageProps} />, { request: other });
```

詳細: [URL and routing](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/url-and-routing.md)（英語）。

### Server Action と記録

Server Action は描いた木から呼ぶと動き、Next が描き直すときは同じリクエストのまま page を描き直す。起きたことは `getNextRequests()`・`getLastNextAction()`・`getNextNavigations()` に残る。

```tsx
import { getLastNextAction, getNextNavigations } from "@rsc-testkit/next";

await userEvent.click(screen.getByRole("button", { name: "Save" }));
await screen.findByText("Saved");
expect(getLastNextAction()?.revalidatedPaths).toEqual([{ path: "/account" }]);
expect(getNextNavigations()).toEqual([]);
```

詳細: [Server Actions, records and matchers](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/server-actions.md)（英語）。

### マッチャ

```tsx
const missing = routeRequest("/posts/[slug]", { url: "/posts/missing" });
await expect(
  renderServer(<Page {...missing.pageProps} />, { request: missing }),
).rejects.toBeNotFound();
await expect(renderServer(<OldPage />)).rejects.toRedirectTo("/new", { status: 308 });
await expect(renderServer(<AdminPage />)).rejects.toBeForbidden();
```

`toBeUnauthorized()` もある。詳細: [Matchers](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/server-actions.md#matchers)（英語）。

## 制限

- ルーティングはしない。遷移は記録し、遷移先の page は描かない
- layout・loading・error のファイルを page の周りに組み立てない。それぞれ単体でテストする
- `"use cache"` は呼ぶたびに実行し、何も保存しない
- Route Handler・`proxy.ts`・`next/og`・`next/font` は動かない

すべての制限: [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md#limitations-of-rsc-testkitnext)（英語）。

## 文書

| ページ                                                                                                                     | 内容                                                             |
| -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [What it checks, and what to check elsewhere](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/scope.md)   | このアダプタのテストで確かめられること、ほかで確かめること       |
| [Supported Next.js APIs](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/api-support.md)                  | 対応する API、設定、next.config                                  |
| [URL and routing](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/url-and-routing.md)                     | `routeRequest`・params・nuqs・layout・loading・error             |
| [Server Actions, records and matchers](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/server-actions.md) | Server Action、`getNextRequests`・`getNextNavigations`、マッチャ |
| ["use cache"](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/use-cache.md)                               | 何が動くか、記録、キャッシュを確かめる場所                       |
| [generateMetadata](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/metadata.md)                         | `MetadataOf` と `ViewportOf`                                     |
| [How it works](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/how-it-works.md)                                | プロセスの配置と、アダプタが足すもの                             |
| [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md)                   | 時間切れとすべての制限                                           |
| [Compatibility](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)                              | 動作を確かめた版                                                 |

文書は英語。

## 貢献

[CONTRIBUTING.md](https://github.com/kotarella1110/rsc-testkit/blob/main/CONTRIBUTING.md) を参照（英語）。

## ライセンス

MIT
