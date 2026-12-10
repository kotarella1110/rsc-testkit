import { createSearchParamsCache, parseAsInteger, parseAsString } from "nuqs/server";

export const searchParsers = {
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};

export const searchParamsCache = createSearchParamsCache(searchParsers);
