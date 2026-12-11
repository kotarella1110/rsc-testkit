# React Server Components Test Kit

[English](./README.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/logo-dark.svg">
    <img alt="rsc-testkit" src="./docs/assets/logo-light.svg" width="360">
  </picture>
</p>

<p align="center"><strong>Server Components を、ブラウザなしでインテグレーションテストする。</strong></p>

rsc-testkit は、React Server Components を部品の単位で React Testing Library でテストする、Vitest 専用のツールキット。Server Component はサーバ側で描き、その結果を jsdom に描くので、Client Component・Server Action・Suspense はそのまま試せる。

```tsx
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { renderServer, rsc, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

const likeMessage = vi.fn<(id: number) => Promise<number>>(async () => 2);
rsc.mock(import("../src/app/db.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  listMessages: async () => [{ id: 7, text: "Hello", likes: 1 }],
  likeMessage,
}));

test("likes a message through a Server Action", async () => {
  await renderServer(<GuestbookPage title="Guestbook" />);
  await userEvent.click(screen.getByRole("button", { name: "Like (1)" }));
  expect(await screen.findByRole("button", { name: "Like (2)" })).toBeInTheDocument();
  expect(likeMessage).toHaveBeenCalledWith(7);
});
```

このテストは、async の Server Component を描き、サーバ側のモジュールを `rsc.mock` で差し替えて `vi.fn` をサーバ側と共有し、Client Component のボタンから Server Action を呼ぶ。[`examples/react/tests/readme-example.test.tsx`](./examples/react/tests/readme-example.test.tsx) として実際に動かしている。

```mermaid
flowchart LR
  test["Test file<br/>renderServer(element, { request })"]
  server["Server side, react-server condition<br/>renders Server Components to Flight<br/>runs Server Actions"]
  client["Test side, jsdom<br/>decodes Flight, renders it with RTL<br/>Client Components"]
  test -- "element, props, request" --> server
  server -- "Flight" --> client
  client -- "Server Action calls" --> server
```

詳細: [How it works](./docs/how-it-works.md)（英語）。

## パッケージ

| パッケージ                                                               | 内容                                                                       | 説明                                    |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------- | --------------------------------------- |
| [`@rsc-testkit/react`](https://www.npmjs.com/package/@rsc-testkit/react) | experimental。Vitest のプラグインと `renderServer`                         | [README](./packages/react/README.ja.md) |
| [`@rsc-testkit/next`](https://www.npmjs.com/package/@rsc-testkit/next)   | experimental。Next.js（App Router）のアダプタ。Next は 16.3 から 16.5 だけ | [README](./packages/next/README.ja.md)  |

どちらも experimental（0.x）で、マイナーの版で API が変わりうる。Vitest でだけ使える。

## 文書

[docs](./docs) に、仕組み・設定・API・Next.js のアダプタ・ガイドをまとめている（英語）:

- [How it works](./docs/how-it-works.md)
- [What it checks, and what to check elsewhere](./docs/next/scope.md)
- `@rsc-testkit/react`: [Configuration](./docs/react/configuration.md)、[API](./docs/react/api.md)、[Writing an adapter](./docs/react/adapters.md)
- `@rsc-testkit/next`: [Supported Next.js APIs](./docs/next/api-support.md)、[URL and routing](./docs/next/url-and-routing.md)、[Server Actions](./docs/next/server-actions.md)、["use cache"](./docs/next/use-cache.md)
- ガイド: [Mocking](./docs/guides/mocking.md)、[Storybook story args](./docs/guides/storybook-args.md)、[generateMetadata](./docs/guides/metadata.md)、[Troubleshooting](./docs/guides/troubleshooting.md)
- [Compatibility](./docs/compatibility.md)
- [Comparison with other approaches](./docs/comparison.md)

## 例

例のテストファイルは、1 つずつ、このツールキットでできることか、できないことを示している。

- [`examples/react`](./examples/react): フレームワークを使わない、`@vitejs/plugin-rsc` の上の React Server Components
- [`examples/next`](./examples/next): `@rsc-testkit/next` と Next.js の App Router

## 貢献

[CONTRIBUTING.md](./CONTRIBUTING.md) を参照（英語）。

## ライセンス

[MIT](./LICENSE)
