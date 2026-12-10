"use client";

import { useState } from "react";

export function ThemeToggle() {
  const [dark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  return <p>Theme: {dark ? "dark" : "light"}</p>;
}
