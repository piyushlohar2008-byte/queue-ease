import { useCallback, useEffect, useMemo, useState } from "react";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import ThemeContext from "./theme-context";

const THEME_KEY = "queueease-theme";

function readInitialTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Storage may be unavailable in privacy-restricted browser contexts.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Keep the current page theme even if browser storage is unavailable.
    }

    if (Capacitor.getPlatform() === "android") {
      const style = theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
      SystemBars.setStyle({ style }).catch(() => {
        // Native system bars may be unavailable during web-only development.
      });
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => current === "dark" ? "light" : "dark");
  }, []);

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
