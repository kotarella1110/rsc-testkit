import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import { MetadataOf, ViewportOf } from "@rsc-testkit/next/metadata" with { env: "react-server" };
import { generateMetadata, generateViewport } from "./__tests__/fixtures/metadataPage.ts" with {
  env: "react-server",
};

function printed(testId: string) {
  return JSON.parse(screen.getByTestId(testId).textContent) as unknown;
}

const post = routeRequest("/posts/[slug]", {
  url: "/posts/hello?page=2",
  cookies: { name: "Ada" },
});

test("MetadataOf calls generateMetadata with the page props and the request, and prints the result", async () => {
  await renderServer(<MetadataOf generate={generateMetadata} {...post.pageProps} />, {
    request: post,
  });
  expect(printed("metadata")).toEqual({
    title: "hello page 2",
    description: "no parent for Ada",
  });
});

test("MetadataOf passes the parent metadata as the second argument", async () => {
  await renderServer(
    <MetadataOf
      generate={generateMetadata}
      parent={{ title: { absolute: "Blog", template: null } }}
      {...post.pageProps}
    />,
    { request: post },
  );
  expect(printed("metadata")).toMatchObject({ description: "Blog for Ada" });
});

test("ViewportOf calls generateViewport and prints the result", async () => {
  const dark = post.with({ url: "/posts/dark" });
  await renderServer(<ViewportOf generate={generateViewport} {...dark.pageProps} />, {
    request: dark,
  });
  expect(printed("viewport")).toEqual({ themeColor: "black" });
});

test("rejects the props of another request", async () => {
  await expect(
    renderServer(<MetadataOf generate={generateMetadata} {...post.pageProps} />),
  ).rejects.toThrow("for another request than the request option");
});
