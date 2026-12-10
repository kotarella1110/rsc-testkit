import "server-only";

export type Message = { id: number; text: string; likes: number };

const messages: Message[] = [
  { id: 1, text: "Hello from the server", likes: 0 },
  { id: 2, text: "Server Components are fun", likes: 2 },
];

export async function listMessages() {
  return messages.map((message) => ({ ...message }));
}

export async function addMessage(text: string) {
  const message = { id: Math.max(0, ...messages.map((m) => m.id)) + 1, text, likes: 0 };
  messages.push(message);
  return message;
}

export async function likeMessage(id: number) {
  const message = messages.find((m) => m.id === id);
  if (!message) throw new Error(`Message ${id} does not exist`);
  message.likes += 1;
  return message.likes;
}

export async function deleteMessage(id: number) {
  const index = messages.findIndex((m) => m.id === id);
  if (index !== -1) messages.splice(index, 1);
}
