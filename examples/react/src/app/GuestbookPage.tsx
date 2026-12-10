import { Suspense } from "react";
import { listMessages } from "./db.ts";
import { DeleteButton } from "./DeleteButton.tsx";
import { LikeButton } from "./LikeButton.tsx";
import { MessageForm } from "./MessageForm.tsx";
import { Stats } from "./Stats.tsx";

export async function GuestbookPage({ title }: { title: string }) {
  const messages = await listMessages();
  return (
    <main>
      <h1>{title}</h1>
      <ul>
        {messages.map((message) => (
          <li key={message.id}>
            <span>{message.text}</span>
            <LikeButton id={message.id} likes={message.likes} />
            <DeleteButton id={message.id} />
          </li>
        ))}
      </ul>
      <MessageForm />
      <Suspense fallback={<p>Counting messages...</p>}>
        <Stats />
      </Suspense>
    </main>
  );
}
