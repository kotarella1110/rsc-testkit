import { globalKey } from "./constants.ts";

export interface NextNavigation {
  type: "push" | "replace";
  // pathname, search and hash for the same origin, the full URL otherwise
  url: string;
  // Whether the navigation did not pass scroll: false
  scroll: boolean;
}

// Lives on globalThis so the records survive when isolate: false re-evaluates this module
const g = globalThis as { [key: symbol]: NextNavigation[] | undefined };
const KEY = globalKey("navigations");

function navigations() {
  return (g[KEY] ??= []);
}

export function addNavigation(navigation: NextNavigation) {
  navigations().push(navigation);
}

// Navigations started in the current test by router.push, router.replace, Link clicks and redirect() in Actions, in order. Nothing navigates
export function getNextNavigations(): readonly NextNavigation[] {
  return [...navigations()];
}

export function clearNextNavigations() {
  navigations().length = 0;
}

export function toNavigationUrl(url: URL) {
  return url.origin === window.location.origin
    ? `${url.pathname}${url.search}${url.hash}`
    : url.href;
}
