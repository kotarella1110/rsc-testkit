export function digestOf(error: unknown) {
  if (error && typeof error === "object" && "digest" in error && typeof error.digest === "string")
    return error.digest;
  return undefined;
}
