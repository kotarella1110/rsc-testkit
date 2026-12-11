declare module "fake-ui" {
  export const Used: string;
}

declare module "fake-consumer" {
  export const ConsumerUsed: string;
}

declare module "fake-client-ui" {
  export function Toggle(): import("react").ReactNode;
}

declare module "fake-client-lib" {
  export function Counter(): import("react").ReactNode;
}

declare module "fake-barrel" {
  export function helper(): string;
  export function useHook(): unknown;
}
