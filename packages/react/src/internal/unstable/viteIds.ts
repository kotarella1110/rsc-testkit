// Mirrors how the Vite dev server converts between ids and URLs, which Vite does not export
const ID_PREFIX = "/@id/";
const NULL_BYTE_PLACEHOLDER = "__x00__";

export function idToUrl(id: string, root: string) {
  if (id.startsWith("\0")) return `${ID_PREFIX}${NULL_BYTE_PLACEHOLDER}${id.slice(1)}`;
  if (id.startsWith(`${root}/`)) return id.slice(root.length);
  return id.startsWith("/") ? `/@fs${id}` : id;
}

export function unwrapId(url: string) {
  if (!url.startsWith(ID_PREFIX)) return url;
  const id = url.slice(ID_PREFIX.length);
  return id.startsWith(NULL_BYTE_PLACEHOLDER) ? `\0${id.slice(NULL_BYTE_PLACEHOLDER.length)}` : id;
}

export function isWrappedId(url: string) {
  return url.startsWith(ID_PREFIX);
}
