import { PACKAGE_NAME } from "./constants.ts";
import {
  assertLayout,
  matchRoute,
  paramsUpTo,
  parseUrl,
  staticPathname,
  toSearchParamsObject,
  type RouteParams,
  type SearchParams,
} from "./route.ts";

// Routes can be registered for completion and checking, as TanStack Router does:
// declare module "@rsc-testkit/next" { interface Register { routes: AppRoutes } }
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Register {}

type RegisteredRoutes = Register extends { routes: infer Routes extends string } ? Routes : never;

type Split<S extends string> = S extends ""
  ? []
  : S extends `${infer Head}/${infer Tail}`
    ? [Head, ...Split<Tail>]
    : [S];

type SegmentsOf<Route extends string> = Route extends `/${infer Rest}` ? Split<Rest> : Split<Route>;

type IsHidden<Segment extends string> = Segment extends `(${string})` | `@${string}` ? true : false;

// The route Next.js generates in AppRoutes: route groups and slots are not part of it
type PathPatternOf<Segments extends string[]> = Segments extends [
  infer Head extends string,
  ...infer Tail extends string[],
]
  ? IsHidden<Head> extends true
    ? PathPatternOf<Tail>
    : `/${Head}${PathPatternOf<Tail>}`
  : "";

type NormalizedRoute<Route extends string> =
  PathPatternOf<SegmentsOf<Route>> extends "" ? "/" : PathPatternOf<SegmentsOf<Route>>;

type ParamOf<Segment extends string> = Segment extends `[[...${infer Name}]]`
  ? { [K in Name]?: string[] }
  : Segment extends `[...${infer Name}]`
    ? { [K in Name]: string[] }
    : Segment extends `[${infer Name}]`
      ? { [K in Name]: string }
      : {};

type ParamsOfSegments<Segments extends string[]> = Segments extends [
  infer Head extends string,
  ...infer Tail extends string[],
]
  ? ParamOf<Head> & ParamsOfSegments<Tail>
  : {};

type Simplify<T> = { [K in keyof T]: T[K] } & {};

// The params a page or layout of the route receives, in the shape of Next's generated ParamMap
export type RouteParamsOf<Route extends string> = Simplify<ParamsOfSegments<SegmentsOf<Route>>>;

type HasDynamic<Route extends string> = Route extends `${string}[${string}` ? true : false;

type UrlPathOf<Segments extends string[]> = Segments extends [
  infer Head extends string,
  ...infer Tail extends string[],
]
  ? IsHidden<Head> extends true
    ? UrlPathOf<Tail>
    : Head extends `[[...${string}]]`
      ? "" | `/${string}`
      : Head extends `[${string}]`
        ? `/${string}${UrlPathOf<Tail>}`
        : `/${Head}${UrlPathOf<Tail>}`
  : "";

type PathOf<Route extends string> =
  UrlPathOf<SegmentsOf<Route>> extends infer Path extends string
    ? Path extends ""
      ? "/"
      : Path
    : never;

// The url of a route: its path, then a search and a hash if any
export type RouteUrl<Route extends string> =
  | PathOf<Route>
  | `${PathOf<Route>}?${string}`
  | `${PathOf<Route>}#${string}`;

// "/", "/(blog)", "/(blog)/posts" and "/(blog)/posts/[slug]" for "/(blog)/posts/[slug]"
type LeadingParts<Segments extends string[], Prefix extends string = ""> = Segments extends [
  infer Head extends string,
  ...infer Tail extends string[],
]
  ? `${Prefix}/${Head}` | LeadingParts<Tail, `${Prefix}/${Head}`>
  : never;

export type LayoutOf<Route extends string> = "/" | LeadingParts<SegmentsOf<Route>>;

// Registered routes are completed; any other string is checked against them after removing route groups and slots
type WithAnyString<Routes extends string> = Routes | (string & {});

export type RouteOption = [RegisteredRoutes] extends [never]
  ? string
  : WithAnyString<RegisteredRoutes>;

type CheckedRoute<Route extends string> = [RegisteredRoutes] extends [never]
  ? Route
  : NormalizedRoute<Route> extends RegisteredRoutes
    ? Route
    : RegisteredRoutes;

// A route that is not registered becomes an intersection with the registered ones, which the argument does not satisfy.
// Without registered routes CheckedRoute<Route> is Route itself, which the rule reports, but registered ones differ
// oxlint-disable-next-line typescript/no-duplicate-type-constituents
type RouteArgument<Route extends string> = Route & CheckedRoute<Route>;

type UrlFields<Route extends string> =
  HasDynamic<Route> extends true
    ? { url: RouteUrl<Route>; searchParams?: never }
    : | { url?: RouteUrl<Route>; searchParams?: never }
      | { url?: PathOf<Route>; searchParams?: SearchParamsInit };

type SearchParamsInit = Record<string, string | string[]> | URLSearchParams;

export type RouteRequestInit<Route extends string> = UrlFields<Route> & {
  hash?: string;
  cookies?: Record<string, string>;
  headers?: HeadersInit;
};

type WithLayout<Route extends string, Layout extends string> = RouteRequestInit<Route> & {
  layout: Layout;
};

export interface PagePropsFor<Route extends string> {
  params: Promise<RouteParamsOf<Route>>;
  searchParams: Promise<SearchParams>;
}

// children and the slots are passed by the test
export interface LayoutPropsFor<Layout extends string> {
  params: Promise<RouteParamsOf<Layout>>;
}

export interface RouteRequest<Route extends string = string> {
  readonly route: Route;
  readonly url: string;
  readonly cookies?: Record<string, string>;
  readonly headers?: Record<string, string>;
  readonly layout?: undefined;
  // The request itself, so that it can be taken by destructuring together with pageProps
  readonly request: this;
  // A new Promise on every read, since a page may await them more than once
  readonly pageProps: PagePropsFor<Route>;
  with(init: Partial<RouteRequestInit<Route>>): RouteRequest<Route>;
}

export interface RouteRequestInLayout<
  Route extends string = string,
  Layout extends string = string,
> extends Omit<RouteRequest<Route>, "layout" | "with"> {
  readonly layout: Layout;
  readonly layoutProps: LayoutPropsFor<Layout>;
  with(init: Partial<RouteRequestInit<Route>>): RouteRequestInLayout<Route, Layout>;
}

const REQUEST_OF = Symbol.for("rsc-testkit.next.requestOf");

// The props are marked with the request they were made for, so renderServer() can tell when they are rendered with another
function marked<T extends object>(value: T, request: object): T {
  Object.defineProperty(value, REQUEST_OF, { value: request });
  return value;
}

export function requestOfProp(value: unknown): object | undefined {
  if ((typeof value === "object" || typeof value === "function") && value !== null)
    return (value as { [REQUEST_OF]?: object })[REQUEST_OF];
  return undefined;
}

type AnyInit = {
  url?: string;
  searchParams?: SearchParamsInit;
  hash?: string;
  cookies?: Record<string, string>;
  headers?: HeadersInit;
  layout?: string;
};

function buildUrl(route: string, init: AnyInit) {
  const base = init.url ?? staticPathname(route);
  if (init.searchParams !== undefined && base.includes("?"))
    throw new Error(
      `[${PACKAGE_NAME}] Both a search in the url "${base}" and searchParams were given. Pass the search in one of them.`,
    );
  const search =
    init.searchParams === undefined
      ? ""
      : new URLSearchParams(
          init.searchParams instanceof URLSearchParams
            ? init.searchParams
            : Object.entries(init.searchParams).flatMap(([key, value]) =>
                (Array.isArray(value) ? value : [value]).map((item) => [key, item]),
              ),
        ).toString();
  const hash = init.hash === undefined ? "" : `#${init.hash.replace(/^#/, "")}`;
  return `${base}${search ? `?${search}` : ""}${hash}`;
}

class RouteRequestImpl {
  readonly url: string;
  readonly cookies?: Record<string, string>;
  readonly headers?: Record<string, string>;
  readonly layout?: string;
  readonly #params: RouteParams;
  readonly #searchParams: URLSearchParams;
  readonly #init: AnyInit;

  constructor(
    readonly route: string,
    init: AnyInit,
  ) {
    this.#init = init;
    this.url = buildUrl(route, init);
    const parsed = parseUrl(this.url);
    this.#params = matchRoute(route, parsed.pathname);
    this.#searchParams = parsed.searchParams;
    if (init.cookies) this.cookies = init.cookies;
    if (init.headers) this.headers = Object.fromEntries(new Headers(init.headers));
    if (init.layout !== undefined) {
      assertLayout(route, init.layout);
      this.layout = init.layout;
    }
  }

  get request() {
    return this;
  }

  get pageProps() {
    return {
      params: marked(Promise.resolve({ ...this.#params }), this),
      searchParams: marked(Promise.resolve(toSearchParamsObject(this.#searchParams)), this),
    };
  }

  get layoutProps() {
    if (this.layout === undefined)
      throw new Error(
        `[${PACKAGE_NAME}] layoutProps needs the layout. Create the request with routeRequest(route, { layout }).`,
      );
    return { params: marked(Promise.resolve(paramsUpTo(this.layout, this.#params)), this) };
  }

  with(init: AnyInit) {
    const next = { ...this.#init, ...init };
    // A new url replaces the search and hash given before, unless they are given again
    if (init.url !== undefined) {
      if (init.searchParams === undefined) delete next.searchParams;
      if (init.hash === undefined) delete next.hash;
    }
    return new RouteRequestImpl(this.route, next);
  }
}

export function routeRequest<const Route extends RouteOption, const Layout extends LayoutOf<Route>>(
  route: RouteArgument<Route>,
  init: WithLayout<Route, Layout>,
): RouteRequestInLayout<Route, Layout>;
export function routeRequest<const Route extends RouteOption>(
  route: RouteArgument<Route>,
  ...init: HasDynamic<Route> extends true
    ? [init: RouteRequestInit<Route> & { layout?: undefined }]
    : [init?: RouteRequestInit<Route> & { layout?: undefined }]
): RouteRequest<Route>;
export function routeRequest(route: string, init: AnyInit = {}): unknown {
  return new RouteRequestImpl(route, init);
}
