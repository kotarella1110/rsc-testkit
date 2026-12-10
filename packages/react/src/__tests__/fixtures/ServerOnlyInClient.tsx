"use client";
import "server-only";

export function ServerOnlyInClient() {
  return <p>should not render</p>;
}
