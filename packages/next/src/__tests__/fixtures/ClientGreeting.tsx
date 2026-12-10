"use client";

export function ClientGreeting() {
  return <p>client: {process.env.CONFIG_GREETING}</p>;
}
