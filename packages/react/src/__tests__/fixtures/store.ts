export const store = { count: 0, messages: [] as string[] };

export function countRender() {
  store.count += 1;
  return store.count;
}
