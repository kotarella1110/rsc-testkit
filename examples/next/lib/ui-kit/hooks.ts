// No "use client": only Client Components call these hooks, and Next.js never evaluates this file for a Server Component that imports formatDate
import { createContext, useContext } from "react";

const ThemeContext = createContext("light");

export const useTheme = () => useContext(ThemeContext);
