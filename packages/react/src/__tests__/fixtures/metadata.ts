import { getCount } from "./data.ts";

export async function generateMetadata({ id }: { id: string }) {
  const { value } = await getCount(id);
  return { title: `item ${id}`, value };
}

export const description = "server only value";
