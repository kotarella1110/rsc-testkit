import { PACKAGE_NAME } from "./constants.ts";
import { nextRouteUtils } from "./internals/shared/routeMatching.ts";

// Same shapes as ParamValue and SearchParams in next/dist/server/request. Written out so the published declarations
// do not import Next.js internals; src/route.types.test.ts checks that they stay equal
export type ParamValue = string | string[] | undefined;
export type SearchParams = { [key: string]: string | string[] | undefined };
export type RouteParams = Record<string, ParamValue>;

export interface NextRoute {
  pathname: string;
  search: string;
  hash: string;
  searchParams: URLSearchParams;
  params: RouteParams;
  segments: string[];
}

// An absolute URL or one starting with // would give an origin that differs from jsdom's, which shifts relative navigations and redirect() targets
const BASE = "http://localhost";

export function parseUrl(url: string) {
  const parsed = url.startsWith("/") ? new URL(url, BASE) : undefined;
  if (!parsed || parsed.origin !== BASE)
    throw new Error(
      `[${PACKAGE_NAME}] The url must be a path that starts with a single "/", but got "${url}". Pass a path such as "/posts/hello?page=2".`,
    );
  return parsed;
}

function routeSegments(route: string) {
  return route.split("/").filter((segment) => segment !== "");
}

const isSlot = (segment: string) => segment.startsWith("@");
const DYNAMIC = /^\[{1,2}(?:\.\.\.)?([^\]]+)\]{1,2}$/;

function assertRoute(route: string) {
  if (!route.startsWith("/"))
    throw new Error(
      `[${PACKAGE_NAME}] The route must start with "/", but got "${route}". Pass the route of the page file, such as "/(blog)/posts/[slug]".`,
    );
}

// The pathname of a route without dynamic segments, used when no url is given
export function staticPathname(route: string) {
  assertRoute(route);
  const pathname = nextRouteUtils().normalizeAppPath(route);
  if (routeSegments(route).some((segment) => DYNAMIC.test(segment)))
    throw new Error(
      `[${PACKAGE_NAME}] The route "${route}" has dynamic segments, so a url is needed. Pass one such as { url: "${pathname.replaceAll(/\[+(?:\.\.\.)?([^\]]+)\]+/g, "$1")}" }.`,
    );
  return pathname;
}

export function matchRoute(route: string, pathname: string): RouteParams {
  assertRoute(route);
  const utils = nextRouteUtils();
  const params = utils.getRouteMatcher(utils.getRouteRegex(utils.normalizeAppPath(route)))(
    pathname,
  );
  if (!params)
    throw new Error(
      `[${PACKAGE_NAME}] The url "${pathname}" does not match the route "${route}". Pass a url of that route, or the route the url belongs to.`,
    );
  return params;
}

export function assertLayout(route: string, layout: string) {
  const routeParts = routeSegments(route);
  const layoutParts = routeSegments(layout);
  if (!layout.startsWith("/") || layoutParts.some((part, index) => routeParts[index] !== part))
    throw new Error(
      `[${PACKAGE_NAME}] The layout "${layout}" is not a part of the route "${route}". Pass the route of the layout file, a leading part of the route such as "${route.slice(0, route.lastIndexOf("/")) || "/"}".`,
    );
}

function segmentValue(segment: string, params: RouteParams) {
  const name = DYNAMIC.exec(segment)?.[1];
  if (name === undefined) return segment;
  const value = params[name];
  return Array.isArray(value) ? value.join("/") : value;
}

// What useSelectedLayoutSegments() returns in the layout: the segments below it, route groups included
export function segmentsBelow(route: string, layout: string, params: RouteParams) {
  return routeSegments(route)
    .slice(routeSegments(layout).length)
    .filter((segment) => !isSlot(segment))
    .map((segment) => segmentValue(segment, params))
    .filter((segment) => segment !== undefined);
}

// A layout receives the params of its own segments and those above it
export function paramsUpTo(layout: string, params: RouteParams): RouteParams {
  const names = new Set(
    routeSegments(layout)
      .map((segment) => DYNAMIC.exec(segment)?.[1])
      .filter((name) => name !== undefined),
  );
  return Object.fromEntries(Object.entries(params).filter(([name]) => names.has(name)));
}

export type RouteRequestFields = {
  url?: string;
  route?: string;
  layout?: string;
};

export function parseRoute(request: RouteRequestFields): NextRoute {
  const parsed = parseUrl(request.url ?? (request.route ? staticPathname(request.route) : "/"));
  const params = request.route ? matchRoute(request.route, parsed.pathname) : {};
  if (request.layout !== undefined) {
    if (!request.route)
      throw new Error(
        `[${PACKAGE_NAME}] A request with a layout needs its route. Create it with routeRequest(route, { layout }).`,
      );
    assertLayout(request.route, request.layout);
  }
  return {
    pathname: parsed.pathname,
    search: parsed.search,
    hash: parsed.hash,
    searchParams: parsed.searchParams,
    params,
    segments:
      request.route && request.layout !== undefined
        ? segmentsBelow(request.route, request.layout, params)
        : [],
  };
}

// Repeated keys become arrays, like the searchParams a Next.js page receives
export function toSearchParamsObject(searchParams: URLSearchParams) {
  const result: SearchParams = {};
  for (const key of new Set(searchParams.keys())) {
    const values = searchParams.getAll(key);
    result[key] = values.length > 1 ? values : values[0];
  }
  return result;
}

// Shaped so useSelectedLayoutSegments follows the children of parentTree down to the page
export function segmentTree(segments: string[], pageSegment: string) {
  return segments.reduceRight<[string, Record<string, unknown>]>(
    (child, segment) => [segment, { children: child }],
    [pageSegment, {}],
  );
}

export function rootTree(segments: string[], pageSegment: string) {
  return ["", { children: segmentTree(segments, pageSegment) }];
}
