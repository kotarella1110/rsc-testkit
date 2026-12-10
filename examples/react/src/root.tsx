import { GuestbookPage } from "./app/GuestbookPage.tsx";

export function Root(props: { url: URL }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <title>Guestbook</title>
      </head>
      <body>
        <GuestbookPage title={`Guestbook at ${props.url.pathname}`} />
      </body>
    </html>
  );
}
