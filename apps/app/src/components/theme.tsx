// Light/dark theme. The choice ("light", "dark" or "system") is kept in localStorage; an inline
// script in <head> applies it before first paint so there is no flash. Dark is the `.dark` class
// (packages/ui's own theme) and `data-theme="Dark"`, the library's Theme mode, which the product's
// theme (`data-brand`, product-theme.tsx) reads for its dark colours (design/tokens/tokens.css).
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

export type Theme = "light" | "dark" | "system";
const STORAGE_KEY = "crm-theme";

export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var h=document.documentElement;h.classList.toggle("dark",d);if(d)h.setAttribute("data-theme","Dark");else h.removeAttribute("data-theme");h.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

function apply(theme: Theme) {
  const dark =
    theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const html = document.documentElement;
  html.classList.toggle("dark", dark);
  if (dark) html.dataset.theme = "Dark";
  else delete html.dataset.theme;
  html.style.colorScheme = dark ? "dark" : "light";
}

const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void }>({
  theme: "system",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");

  useEffect(() => {
    try {
      setThemeState((localStorage.getItem(STORAGE_KEY) as Theme | null) ?? "system");
    } catch {
      // Storage can be unavailable (private mode); keep the default.
    }
  }, []);

  useEffect(() => {
    if (theme !== "system") return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore: the theme still applies for this page view.
    }
    apply(next);
  }, []);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
