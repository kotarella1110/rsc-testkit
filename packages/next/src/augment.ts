// oxlint-disable-next-line unicorn/require-module-specifiers -- Makes this file a module so declare module augments instead of replacing
export {};

declare module "@rsc-testkit/react" {
  interface RequestContext {
    cookies?: Record<string, string>;
    headers?: Record<string, string>;
    // pathname, search and hash. Defaults to the path of route, or "/"
    url?: string;
    // The route of the page file, such as "/(blog)/posts/[slug]". params are matched from url with it
    route?: string;
    // The route of the layout file the rendered component is in, a leading part of route
    layout?: string;
  }
}

declare module "vitest" {
  // The type parameters must match the vitest declaration to merge. T is unused
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    T = unknown,
  > {
    toBeNotFound(): R;
    toBeForbidden(): R;
    toBeUnauthorized(): R;
    // url is compared with equals, so asymmetric matchers such as expect.stringMatching() work
    toRedirectTo(url: string, options?: { type?: "push" | "replace"; status?: 307 | 308 }): R;
  }
}
