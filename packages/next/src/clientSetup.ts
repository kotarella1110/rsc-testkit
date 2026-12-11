import { afterEach, expect, inject } from "vitest";
import type { RscPhase, RenderControls } from "@rsc-testkit/react/adapter";
import { digestOf } from "./digest.ts";
import { createElement, type ReactNode } from "react";
import { installNextClientResolution } from "./internals/client/resolution.ts";
import {
  getClientInternals,
  NextRouterProvider,
  type RouterAction,
} from "./internals/client/router.ts";
import {
  createHttpError,
  createRedirectError,
  type NextHttpError,
  type NextRedirectError,
} from "./errors.ts";
import { CONFIG_KEY, type NextTestConfig } from "./config.ts";
import { installAsyncLocalStorage } from "./internals/shared/asyncLocalStorage.ts";
import { addNavigation, clearNextNavigations, toNavigationUrl } from "./navigations.ts";
import { clearNextRequests } from "./requests.ts";
import { applyNextConfig, getNextConfig } from "./runtimeConfig.ts";
import { parseRoute } from "./route.ts";
import { requestOfProp } from "./routeRequest.ts";
import { PACKAGE_NAME } from "./constants.ts";

// Some Next.js modules capture process.env when they load, so this runs before the test files
applyNextConfig(inject(CONFIG_KEY as never) as NextTestConfig);

// If setup files on the test side load next/navigation first, Next.js creates a no-op stand-in for AsyncLocalStorage
installAsyncLocalStorage();
// Installed before the test files load next/link and others
installNextClientResolution();

// Do not carry the jsdom URL changed for one test over to the next
const initialHref = window.location.href;

afterEach(() => {
  clearNextRequests();
  clearNextNavigations();
  if (window.location.href !== initialHref)
    window.history.replaceState(window.history.state, "", initialHref);
});

// Nothing navigates (no URL change, no rendering of the target), so navigation actions of the Next.js router are only recorded, and refresh renders again on the server
function handleRouterAction(action: RouterAction, controls: RenderControls) {
  const next = getClientInternals();
  if (action.type === next.ACTION_REFRESH) {
    void controls.refresh();
    return;
  }
  if (action.type === next.ACTION_NAVIGATE && action.url) {
    addNavigation({
      type: action.navigateType ?? "push",
      url: toNavigationUrl(action.url),
      scroll: action.scrollBehavior !== next.NoScroll,
    });
  }
}

type RouteRequest = Parameters<typeof parseRoute>[0] | undefined;

// Relative router.push URLs and redirect() in Actions resolve against the jsdom URL, so align it with the given url
function syncLocation(route: ReturnType<typeof parseRoute>) {
  // oxlint-disable-next-line no-underscore-dangle -- Next.js reads this process.env key
  const basePath = process.env.__NEXT_ROUTER_BASEPATH ?? "";
  window.history.replaceState(
    window.history.state,
    "",
    basePath + route.pathname + route.search + route.hash,
  );
}

export function wrapUI(ui: ReactNode, requestContext: unknown, controls: RenderControls) {
  const request = requestContext as RouteRequest;
  const route = parseRoute(request ?? {});
  if (request?.url !== undefined) syncLocation(route);
  return createElement(
    NextRouterProvider,
    {
      route,
      onAction: (action: RouterAction) => handleRouterAction(action, controls),
      images: getNextConfig().images,
    },
    ui,
  );
}

// pageProps and layoutProps carry the request they were made for. Rendering them with another request would give the
// page params and searchParams that differ from what cookies(), headers() and the hooks read
export function checkRootProps(props: object, request: unknown) {
  for (const [name, value] of Object.entries(props)) {
    const madeFor = requestOfProp(value);
    if (madeFor === undefined || madeFor === request) continue;
    throw new Error(
      `[${PACKAGE_NAME}] The ${name} prop was made by routeRequest() for another request than the request option${request === undefined ? ", which is missing" : ""}. Pass the request the props came from: const { request, pageProps } = routeRequest(...); renderServer(<Page {...pageProps} />, { request }).`,
    );
  }
}

// With isolate: false this file can be re-evaluated and the classes differ, so compare names instead of instanceof
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- The type parameter names the type the caller expects from untyped data
function isError<T extends Error>(value: unknown, name: string): value is T {
  return value instanceof Error && value.name === name;
}

type RedirectOptions = { type?: "push" | "replace"; status?: 307 | 308 };

const HTTP_ERROR = "NEXT_HTTP_ERROR_FALLBACK";
const REDIRECT = "NEXT_REDIRECT";

export function mapError(error: unknown, phase: RscPhase) {
  const digest = digestOf(error);
  if (!digest) return error;
  const parts = digest.split(";");
  if (parts[0] === HTTP_ERROR) {
    const status = Number(parts[1]);
    return createHttpError(status, digest);
  }
  if (parts[0] === REDIRECT) {
    // The URL can contain ";", so cut the parts before and after as Next.js does and use the rest as the URL
    const url = parts.slice(2, -2).join(";");
    const redirect = createRedirectError(
      url,
      parts[1] as "push" | "replace",
      Number(parts.at(-2)),
      digest,
      // Next's router starts the navigation for a redirect in an Action and then rejects the Action's Promise with handled set
      phase === "action",
    );
    if (phase === "action") {
      addNavigation({
        type: redirect.type,
        url: toNavigationUrl(new URL(url, window.location.href)),
        scroll: true,
      });
    }
    return redirect;
  }
  return error;
}

function httpErrorMatcher(status: number, call: string) {
  return (received: unknown) => {
    const pass = isError<NextHttpError>(received, "NextHttpError") && received.status === status;
    return {
      pass,
      message: () =>
        pass
          ? `Expected the render not to end with ${call}, but it did.`
          : `Expected the render to end with ${call}, but got ${String(received)}.`,
    };
  };
}

expect.extend({
  toBeForbidden: httpErrorMatcher(403, "forbidden()"),
  toBeUnauthorized: httpErrorMatcher(401, "unauthorized()"),
  toBeNotFound(received: unknown) {
    const pass = isError<NextHttpError>(received, "NextHttpError") && received.status === 404;
    return {
      pass,
      message: () =>
        pass
          ? "Expected the render not to end with notFound(), but it did."
          : `Expected the render to end with notFound(), but got ${String(received)}.`,
    };
  },
  toRedirectTo(received: unknown, url: unknown, options: RedirectOptions = {}) {
    const pass =
      isError<NextRedirectError>(received, "NextRedirectError") &&
      this.equals(received.url, url) &&
      (options.type === undefined || received.type === options.type) &&
      (options.status === undefined || received.status === options.status);
    const expected = [
      this.utils.printExpected(url),
      ...(options.type === undefined ? [] : [options.type]),
      ...(options.status === undefined ? [] : [String(options.status)]),
    ].join(", ");
    return {
      pass,
      message: () =>
        pass
          ? `Expected no redirect to ${expected}, but it redirected.`
          : `Expected a redirect to ${expected}, but got ${String(received)}.`,
    };
  },
});
