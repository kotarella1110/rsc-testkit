import { createRequire, registerHooks } from "node:module";
import {
  createElement,
  Fragment,
  startTransition,
  useEffect,
  useRef,
  useState,
  type Context,
  type ReactNode,
  type RefObject,
} from "react";
import { globalKey } from "./constants.ts";
import { rootTree, type NextRoute } from "./route.ts";

// Everything on the test side that relies on unexported internals of Next.js (router Contexts, the action queue, router action shapes) lives here.
// test/clientInternals.test.tsx fails when an upgrade of Next.js changes them

// Load the CommonJS next/dist through Node, as Vitest does, to share the instances that next/navigation in the app's Client Components uses.
// The ESM copies (next/dist/esm) have their own Contexts
const require = createRequire(import.meta.url);

const g = globalThis as { [key: symbol]: unknown };
const HOOKS_KEY = globalKey("clientResolution");

// The Next.js bundler replaces react-server-dom-webpack used by the Next.js client code with the copy in next/dist/compiled.
// Loaded through Node there is no such replacement, and next/link and the router modules fail to load
export function installNextClientResolution() {
  if (g[HOOKS_KEY]) return;
  g[HOOKS_KEY] = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        specifier.startsWith("react-server-dom-webpack/") &&
        context.parentURL?.includes("/node_modules/next/dist/")
      )
        return nextResolve(`next/dist/compiled/${specifier}`, context);
      return nextResolve(specifier, context);
    },
  });
}

export type RouterAction = {
  type: string;
  url?: URL;
  navigateType?: "push" | "replace";
  scrollBehavior?: number;
};

type ActionQueue = {
  state: unknown;
  dispatch: (action: RouterAction, setState: unknown) => void;
};

type ClientInternals = {
  AppRouterContext: Context<unknown>;
  LayoutRouterContext: Context<unknown>;
  GlobalLayoutRouterContext: Context<unknown>;
  PathnameContext: Context<unknown>;
  SearchParamsContext: Context<unknown>;
  PathParamsContext: Context<unknown>;
  NavigationPromisesContext: Context<unknown>;
  publicAppRouterInstance: unknown;
  createMutableActionQueue: (state: unknown) => ActionQueue;
  useActionQueue: (queue: ActionQueue) => unknown;
  ACTION_REFRESH: string;
  ACTION_NAVIGATE: string;
  ACTION_RESTORE: string;
  NoScroll: number;
  PAGE_SEGMENT_KEY: string;
  ImageConfigContext: Context<unknown>;
  OfflineProvider: (props: { children?: ReactNode }) => ReactNode;
};

let internals: ClientInternals | undefined;

function load(): ClientInternals {
  installNextClientResolution();
  const appRouterContext = require("next/dist/shared/lib/app-router-context.shared-runtime");
  const hooksContext = require("next/dist/shared/lib/hooks-client-context.shared-runtime");
  const instance = require("next/dist/client/components/app-router-instance");
  const types = require("next/dist/client/components/router-reducer/router-reducer-types");
  return {
    AppRouterContext: appRouterContext.AppRouterContext,
    LayoutRouterContext: appRouterContext.LayoutRouterContext,
    GlobalLayoutRouterContext: appRouterContext.GlobalLayoutRouterContext,
    PathnameContext: hooksContext.PathnameContext,
    SearchParamsContext: hooksContext.SearchParamsContext,
    PathParamsContext: hooksContext.PathParamsContext,
    NavigationPromisesContext: hooksContext.NavigationPromisesContext,
    publicAppRouterInstance: instance.publicAppRouterInstance,
    createMutableActionQueue: instance.createMutableActionQueue,
    useActionQueue: require("next/dist/client/components/use-action-queue").useActionQueue,
    ACTION_REFRESH: types.ACTION_REFRESH,
    ACTION_NAVIGATE: types.ACTION_NAVIGATE,
    ACTION_RESTORE: types.ACTION_RESTORE,
    NoScroll: types.ScrollBehavior.NoScroll,
    PAGE_SEGMENT_KEY: require("next/dist/shared/lib/segment").PAGE_SEGMENT_KEY,
    ImageConfigContext: require("next/dist/shared/lib/image-config-context.shared-runtime")
      .ImageConfigContext,
    OfflineProvider: require("next/dist/client/components/use-offline").OfflineProvider,
  };
}

export function getClientInternals() {
  return (internals ??= load());
}

const QUEUE_KEY = globalKey("actionQueue");
type SharedQueue = {
  queue: ActionQueue;
  handle: (action: RouterAction) => void;
};

// Next.js creates one action queue per process and throws on the second. Reuse it when isolate: false re-evaluates this module
function sharedQueue(): SharedQueue {
  const existing = g[QUEUE_KEY] as SharedQueue | undefined;
  if (existing) return existing;
  const next = getClientInternals();
  const tree = rootTree([], next.PAGE_SEGMENT_KEY);
  const shared: SharedQueue = {
    // The router state is a minimal tree with only the page. Navigations are not performed, so Next's reducer never runs
    queue: next.createMutableActionQueue({
      tree,
      root: null,
      pushRef: {
        pendingPush: false,
        mpaNavigation: false,
        preserveCustomHistoryState: true,
      },
      scrollRef: {
        scrollRef: null,
        forceScroll: false,
        onlyHashChange: false,
        hashFragment: null,
      },
      canonicalUrl: "/",
      renderedSearch: "",
      nextUrl: "/",
      previousNextUrl: null,
      debugInfo: null,
    }),
    handle: () => {},
  };
  shared.queue.dispatch = (action) => shared.handle(action);
  g[QUEUE_KEY] = shared;
  return shared;
}

function RouterDispatch({ onAction }: { onAction: (action: RouterAction) => void }) {
  const shared = sharedQueue();
  // Like Next's useActionQueue, the dispatch target is chosen on render. With several renderServer() calls the last one rendered wins
  shared.handle = onAction;
  getClientInternals().useActionQueue(shared.queue);
  return null;
}

type Location = { pathname: string; searchParams: URLSearchParams };

function currentLocation(): Location {
  const url = new URL(window.location.href);
  return { pathname: url.pathname, searchParams: url.searchParams };
}

type HistoryTask = { synced: boolean; navigated: boolean };

function currentTask(
  task: RefObject<HistoryTask | null>,
  setLocation: (location: Location) => void,
): HistoryTask {
  if (task.current) return task.current;
  const created = { synced: false, navigated: false };
  task.current = created;
  queueMicrotask(() => {
    task.current = null;
    if (created.synced && !created.navigated) startTransition(() => setLocation(currentLocation()));
  });
  return created;
}

// Next's AppRouter syncs its state when code outside the router calls history.pushState or replaceState (shallow URL
// updates such as nuqs makes), so usePathname and useSearchParams follow the URL without a request to the server.
// A router.push or replace in the same transition (nuqs with shallow: false) holds the sync until the server's render
// arrives. Navigations are only recorded here, so such a sync is dropped and the rerender with the new URL applies it.
// The transition cannot be observed, so updates made in the same task stand for it
function useHistoryLocation(initial: Location) {
  const [location, setLocation] = useState(initial);
  const task = useRef<HistoryTask | null>(null);
  useEffect(() => {
    const history = window.history;
    const pushState = history.pushState.bind(history);
    const replaceState = history.replaceState.bind(history);
    const sync = () => {
      currentTask(task, setLocation).synced = true;
    };
    history.pushState = (...args) => {
      pushState(...args);
      sync();
    };
    history.replaceState = (...args) => {
      replaceState(...args);
      sync();
    };
    window.addEventListener("popstate", sync);
    return () => {
      history.pushState = pushState;
      history.replaceState = replaceState;
      window.removeEventListener("popstate", sync);
    };
  }, []);
  const holdSync = () => {
    currentTask(task, setLocation).navigated = true;
  };
  return [location, holdSync] as const;
}

export function NextRouterProvider({
  route,
  onAction,
  images,
  children,
}: {
  route: NextRoute;
  onAction: (action: RouterAction) => void;
  // The images option of next.config. The Next.js bundler puts it in process.env.__NEXT_IMAGE_OPTS, but process.env cannot hold objects
  images: unknown;
  children?: ReactNode;
}) {
  const next = getClientInternals();
  const [location, holdHistorySync] = useHistoryLocation({
    pathname: route.pathname,
    searchParams: route.searchParams,
  });
  const tree = rootTree(route.segments, next.PAGE_SEGMENT_KEY);
  const search = location.searchParams.toString();
  const url = location.pathname + (search ? `?${search}` : "");
  const providers: [Context<unknown>, unknown][] = [
    [next.ImageConfigContext, images],
    [next.NavigationPromisesContext, null],
    [next.PathParamsContext, route.params],
    [next.PathnameContext, location.pathname],
    [next.SearchParamsContext, location.searchParams],
    [
      next.GlobalLayoutRouterContext,
      { tree, scrollRef: null, nextUrl: location.pathname, previousNextUrl: null },
    ],
    [next.AppRouterContext, next.publicAppRouterInstance],
    [
      next.LayoutRouterContext,
      {
        parentTree: tree,
        // useRouter reads bfcacheId (Next.js 16.3 from parentCacheNode). There is no rendered tree, so use Next's default of 0
        parentRenderTree: { data: { bfcacheId: 0 } },
        parentCacheNode: { bfcacheId: 0 },
        parentSegmentPath: null,
        parentParams: route.params,
        parentLoadingData: null,
        debugNameContext: "/",
        url,
        isActive: true,
      },
    ],
  ];
  // Wrapped only when useOffline is enabled, as Next's AppRouter does
  // oxlint-disable-next-line no-underscore-dangle -- Next.js reads this process.env key
  const content = process.env.__NEXT_USE_OFFLINE
    ? createElement(next.OfflineProvider, null, children)
    : children;
  return providers.reduceRight<ReactNode>(
    (inner, [context, value]) => createElement(context.Provider, { value }, inner),
    createElement(
      Fragment,
      null,
      createElement(RouterDispatch, {
        onAction: (action) => {
          if (action.type === next.ACTION_NAVIGATE) holdHistorySync();
          onAction(action);
        },
      }),
      content,
    ),
  );
}
