"use client";

import dynamic from "next/dynamic";
import Link, { useLinkStatus } from "next/link";
import { useOffline } from "next/offline";
import Script from "next/script";
import { useState } from "react";

const Comments = dynamic(
  () =>
    new Promise<void>((resolve) => setTimeout(resolve, 50))
      .then(() => import("./Comments.tsx"))
      .then((module) => module.Comments),
  { loading: () => <p>Loading comments...</p> },
);

function LinkStatus() {
  const { pending } = useLinkStatus();
  return <span>{pending ? " (opening)" : ""}</span>;
}

export function Extras() {
  const [showComments, setShowComments] = useState(false);
  const offline = useOffline();
  return (
    <aside>
      <Script id="analytics" src="https://analytics.example.com/script.js" />
      <p>{offline ? "You are offline" : "You are online"}</p>
      <Link href="/posts/hello">
        Read the first post
        <LinkStatus />
      </Link>
      {showComments ? (
        <Comments />
      ) : (
        <button onClick={() => setShowComments(true)}>Show comments</button>
      )}
    </aside>
  );
}
