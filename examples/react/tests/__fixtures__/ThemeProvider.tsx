"use client";

import { createContext, use, useState, type ReactNode } from "react";

type Theme = "light" | "dark";

const ThemeContext = createContext<{ theme: Theme; toggle: () => void } | null>(null);

export function ThemeProvider({ initial, children }: { initial: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState(initial);
  const toggle = () => setTheme(theme === "light" ? "dark" : "light");
  return <ThemeContext value={{ theme, toggle }}>{children}</ThemeContext>;
}

export function ThemeSwitch() {
  const context = use(ThemeContext);
  if (!context) throw new Error("ThemeSwitch must be inside ThemeProvider");
  return <button onClick={context.toggle}>Theme: {context.theme}</button>;
}
