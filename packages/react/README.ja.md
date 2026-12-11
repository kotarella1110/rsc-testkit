# @rsc-testkit/react

[English](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/react/README.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-dark.svg">
    <img alt="rsc-testkit" src="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-light.svg" width="360">
  </picture>
</p>

<p align="center"><strong>Server Components を、ブラウザなしでインテグレーションテストする。</strong></p>

> [!WARNING]
> experimental。Vite・Vitest・`@vitejs/plugin-rsc` の公開していない作りに頼っている。0.x の間は、マイナーの版で API が変わりうる。

React Server Components を、React Testing Library（RTL）で部品の単位でテストする、Vitest 用のツールキット。Server Component はサーバ側で描き、その結果を jsdom に描くので、Client Component・Server Action・Suspense は RTL でそのまま試せる。

RTL だけでは試せない。Server Component のモジュールは `react-server` の条件で解決する必要があり、クライアントの `react-dom` は async の部品を描けず、Server Component を直接呼ぶと `"use client"` の境界が消える。

Next.js（App Router）のアダプタは [`@rsc-testkit/next`](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/next/README.ja.md)。

## インストール

```sh
npm install --save-dev @rsc-testkit/react
```

peer の依存は `vite`・`vitest`・`react` と `react-dom`（`^19.1.0`）・`@testing-library/react`（[試した版](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)、英語）。`@vitejs/plugin-rsc` は、テストで試した版が依存として入る。アプリが自分の plugin-rsc を入れていても、このツールは自分の版を使う。Node.js は `^24.0.0 || >=26.0.0`。Vitest のプラグインなので、Jest などほかのテストの実行器では使えない。

## 設定

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { rscTestkit } from "@rsc-testkit/react/plugin";

export default defineConfig({
  plugins: [react(), rscTestkit()],
  test: { environment: "jsdom" },
});
```

`with { env: "react-server" }` の型検査には、TypeScript 5.3 以上で、`module` を `esnext`・`preserve`・`nodenext` のどれかにする。オプションと Vite+ のプロジェクト: [Configuration](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/configuration.md)（英語）。

## 例

```tsx
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { renderServer, rsc, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "./GuestbookPage" with { env: "react-server" };

const likeMessage = vi.fn<(id: number) => Promise<number>>(async () => 2);
rsc.mock(import("./db"), async (importOriginal) => ({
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

[examples](https://github.com/kotarella1110/rsc-testkit/tree/main/examples) では、できることとできないことを 1 つずつテストファイルで示している（フレームワークなしと、Next.js の App Router）。

## 使い方

### 描く

Server Component は `with { env: "react-server" }` を付けて読み込む。要素を `renderServer` に渡したときにサーバ側で読み込む。ルートの props はそのまま部品に届く。

```tsx
const view = await renderServer(<Page id="1" />, { request: { locale: "en" } });
await userEvent.click(screen.getByRole("button", { name: "Like" }));
await view.rerender(<Page id="2" />); // renders again on the server with new props
await view.refresh(); // renders again with the same props
```

`request` はサーバ側で `@rsc-testkit/react/server` の `getRequestContext()` から読み、型は宣言のマージで付ける:

```ts
declare module "@rsc-testkit/react" {
  interface RequestContext {
    locale?: string;
  }
}
```

詳細: [API](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/api.md)（英語）。

### サーバ側のモジュールの差し替え

```tsx
import { rsc } from "@rsc-testkit/react";

const getUser = vi.fn();
rsc.mock(import("./db"), async (importOriginal) => ({ ...(await importOriginal()), getUser }));
```

`vi.mock` はテストの側にしか効かない。詳細: [Mocking](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/mocking.md)（英語）。

### MSW による HTTP API の差し替え

サーバ側の `fetch` もテストと同じプロセスで動くので、Vitest の `setupFiles` で立てた MSW のサーバが答える。

```ts
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

詳細: [Mocking](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/mocking.md#http-apis-with-msw)（英語）。

## 制限

- 部品の単位で描く。URL からのルーティング、layout の組み立て、ページ全体は E2E テストに任せる
- Vitest の既定の `isolate: true` では、テストファイルごとにサーバ側のモジュールを評価し直す

すべての制限: [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md#limitations-of-rsc-testkitreact)（英語）。

## 文書

| ページ                                                                                                       | 内容                                                                  |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| [How it works](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/how-it-works.md)                  | プロセスの配置、`renderServer` 1 回の流れ、RTL がそのまま使える理由   |
| [Configuration](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/configuration.md)          | オプション、`server.*`、`define`、変換結果の保存、外部化、lazy barrel |
| [API](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/api.md)                              | `renderServer`・`rerender`・`refresh`・`rsc.mock`・`RequestContext`   |
| [Writing an adapter](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/adapters.md)          | アダプタ向けの API（実験的）                                          |
| [Mocking](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/mocking.md)                     | `rsc.mock`・MSW・`vi.mock` の使い分け                                 |
| [Storybook story args](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/storybook-args.md) | story の args を使い回す                                              |
| [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md)     | サーバ側の状態、時間切れ、制限                                        |
| [Compatibility](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)                | 動作を確かめた版                                                      |

文書は英語。

## 貢献

[CONTRIBUTING.md](https://github.com/kotarella1110/rsc-testkit/blob/main/CONTRIBUTING.md) を参照（英語）。

## ライセンス

MIT
