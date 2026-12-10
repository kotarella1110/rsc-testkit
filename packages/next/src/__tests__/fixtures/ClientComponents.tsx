"use client";
import { Suspense, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import Form from "next/form";
import Script from "next/script";
import dynamic from "next/dynamic";
import { catchError, type ErrorInfo } from "next/error";
import { useOffline } from "next/offline";
import { failures } from "./failures.ts";

const Lazy = dynamic(() => import("./LazyMessage.tsx").then((m) => m.LazyMessage));
const SlowLazy = dynamic(
  () =>
    new Promise<void>((resolve) => setTimeout(resolve, 50))
      .then(() => import("./LazyMessage.tsx"))
      .then((m) => m.LazyMessage),
  { loading: () => <p>dynamic loading</p> },
);

function Status() {
  const { pending } = useLinkStatus();
  return <span>{pending ? "pending" : "idle"}</span>;
}

function Flaky() {
  if (failures.failing) throw new Error("flaky failed");
  return <p>flaky ok</p>;
}

const Boundary = catchError(function Fallback(
  _props: { children?: React.ReactNode },
  { error, retry }: ErrorInfo,
) {
  return (
    <div>
      <p>caught: {(error as Error).message}</p>
      <button onClick={() => retry()}>retry</button>
    </div>
  );
});

function DynamicOnDemand() {
  const [shown, setShown] = useState(false);
  return shown ? <SlowLazy /> : <button onClick={() => setShown(true)}>show dynamic</button>;
}

export function ClientComponents() {
  const [submitted, setSubmitted] = useState("");
  return (
    <section>
      <Link href="/from-client" scroll={false}>
        client link <Status />
      </Link>
      <Form action={(form: FormData) => setSubmitted(form.get("q") as string)}>
        <input name="q" aria-label="q" defaultValue="hello" />
        <button>search</button>
      </Form>
      <p>submitted: {submitted || "none"}</p>
      <Script id="inline-script">{"window.__scriptRan = true;"}</Script>
      <Script
        id="external-script"
        src="https://cdn.example.com/widget.js"
        strategy="afterInteractive"
      />
      <Suspense fallback={<p>loading lazy</p>}>
        <Lazy />
      </Suspense>
      <DynamicOnDemand />
      <p>offline: {String(useOffline())}</p>
      <Boundary>
        <Flaky />
      </Boundary>
    </section>
  );
}
