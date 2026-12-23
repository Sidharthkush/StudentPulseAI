import { useLayoutEffect, useState, type ReactNode } from "react";
import { Theme } from "../hooks/useTheme";
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, set] = useState(() =>
    localStorage.theme
      ? localStorage.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  return (
    <Theme.Provider
      value={{
        dark,
        toggle() {
          localStorage.theme = dark ? "light" : "dark";
          set(!dark);
        },
      }}
    >
      {children}
    </Theme.Provider>
  );
}
