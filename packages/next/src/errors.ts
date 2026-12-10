const HTTP_ERROR_MESSAGES: Record<number, string> = {
  404: "notFound() was called",
  403: "forbidden() was called",
  401: "unauthorized() was called",
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly digest: string,
  ) {
    super(HTTP_ERROR_MESSAGES[status] ?? `Next.js HTTP error (${status})`);
    this.name = "NextHttpError";
  }
}

class RedirectError extends Error {
  constructor(
    readonly url: string,
    readonly type: "push" | "replace",
    readonly status: number,
    readonly digest: string,
    readonly handled: boolean,
  ) {
    super(`Redirected to ${url} (${type}, ${status})`);
    this.name = "NextRedirectError";
  }
}

export function createHttpError(status: number, digest: string): NextHttpError {
  return new HttpError(status, digest) as NextHttpError;
}

export function createRedirectError(
  url: string,
  type: "push" | "replace",
  status: number,
  digest: string,
  handled: boolean,
): NextRedirectError {
  return new RedirectError(url, type, status, digest, handled) as NextRedirectError;
}

// What renderServer() and Server Actions throw for notFound(), forbidden() and unauthorized()
export interface NextHttpError extends Error {
  readonly name: "NextHttpError";
  readonly status: 401 | 403 | 404;
  // Next's internal digest, whose format may change
  readonly digest: string;
}

// What renderServer() and Server Actions throw for redirect() and permanentRedirect()
export interface NextRedirectError extends Error {
  readonly name: "NextRedirectError";
  readonly url: string;
  readonly type: "push" | "replace";
  readonly status: 307 | 308;
  // true when a Server Action ended with redirect() and the navigation was recorded, as Next's router marks it
  readonly handled: boolean;
  readonly digest: string;
}

type ErrorGuard<T> = {
  [Symbol.hasInstance](value: unknown): value is T;
};

// Only instanceof is public: the errors are created from Next's digest, so there is nothing for users to construct.
// The name is compared because with isolate: false this file can be evaluated more than once
function guard<T>(name: string): ErrorGuard<T> {
  return {
    [Symbol.hasInstance]: (value: unknown): value is T =>
      value instanceof Error && value.name === name,
  };
}

export const NextHttpError: ErrorGuard<NextHttpError> = guard("NextHttpError");
export const NextRedirectError: ErrorGuard<NextRedirectError> = guard("NextRedirectError");
