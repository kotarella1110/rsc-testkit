// The matchers of @rsc-testkit/next (toBeNotFound and others) are registered by nextAdapter(); this line brings their types
/// <reference types="@rsc-testkit/next" />
import type { AppRoutes } from "../.next/types/routes";

// The routes Next.js generates, so routeRequest() completes and checks them
declare module "@rsc-testkit/next" {
  interface Register {
    routes: AppRoutes;
  }
}
