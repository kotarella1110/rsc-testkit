import { createRequire } from "node:module";

// No public Next.js API returns the request URL, so read the request store Next.js uses during render
const { workUnitAsyncStorage } = createRequire(import.meta.url)(
  "next/dist/server/app-render/work-unit-async-storage.external",
) as {
  workUnitAsyncStorage: {
    getStore(): { url?: { pathname: string; search: string } } | undefined;
  };
};

export function RequestUrl() {
  const url = workUnitAsyncStorage.getStore()?.url;
  return (
    <p>
      request url: {url?.pathname}
      {url?.search}
    </p>
  );
}
