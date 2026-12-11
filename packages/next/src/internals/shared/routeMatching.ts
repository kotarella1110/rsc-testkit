import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

type RouteMatcher = (pathname: string) => Record<string, string | string[] | undefined> | false;

type RouteUtils = {
  normalizeAppPath: (route: string) => string;
  getRouteRegex: (route: string) => object;
  getRouteMatcher: (regex: object) => RouteMatcher;
};

let routeUtils: RouteUtils | undefined;

// Next's own route matching, so params are decoded and catch-alls split as in Next.js
export function nextRouteUtils(): RouteUtils {
  if (routeUtils) return routeUtils;
  routeUtils = {
    normalizeAppPath: require("next/dist/shared/lib/router/utils/app-paths").normalizeAppPath,
    getRouteRegex: require("next/dist/shared/lib/router/utils/route-regex").getRouteRegex,
    getRouteMatcher: require("next/dist/shared/lib/router/utils/route-matcher").getRouteMatcher,
  };
  return routeUtils;
}
