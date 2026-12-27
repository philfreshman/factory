import { forget, readStored, store } from "@/lib/storage";

export type Theme = "system" | "light" | "dark";

/** `index.html` reads the same key before the first paint. */
export const THEME_KEY = "factory-theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function readTheme(): Theme {
    const stored = readStored(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
}

export function rememberTheme(theme: Theme): void {
    if (theme === "system") {
        forget(THEME_KEY);
    } else {
        store(THEME_KEY, theme);
    }
}

export function applyTheme(theme: Theme): void {
    const isDark = theme === "dark" || (theme === "system" && matchMedia(DARK_QUERY).matches);
    const root = document.documentElement;
    root.classList.toggle("dark", isDark);
    // Scrollbars follow this and not the class.
    root.style.colorScheme = isDark ? "dark" : "light";
}

/** Calls `onChange` when the system changes between light and dark. Returns how to stop. */
export function watchSystemTheme(onChange: () => void): () => void {
    const query = matchMedia(DARK_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}
