import { listMessages } from "./db.ts";

export async function Stats() {
  await new Promise((resolve) => setTimeout(resolve, 50));
  const messages = await listMessages();
  return <p>{messages.length} messages</p>;
}
