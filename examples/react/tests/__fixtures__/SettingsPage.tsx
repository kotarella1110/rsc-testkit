import { ThemeProvider, ThemeSwitch } from "./ThemeProvider.tsx";

export function SettingsPage() {
  return (
    <ThemeProvider initial="light">
      <h1>Settings</h1>
      <ThemeSwitch />
    </ThemeProvider>
  );
}
