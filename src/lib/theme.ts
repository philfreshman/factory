export type Theme = "system" | "light" | "dark";

/** `index.html` reads the same key before the first paint. */
export const THEME_KEY = "factory-theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function readTheme(): Theme {
    const stored = storedTheme();
    return stored === "light" || stored === "dark" ? stored : "system";
}

function storedTheme(): string | null {
    try {
        return localStorage.getItem(THEME_KEY);
    } catch {
        // The browser blocks storage for this site.
        return null;
    }
}

export function rememberTheme(theme: Theme): void {
    try {
        if (theme === "system") {
            localStorage.removeItem(THEME_KEY);
        } else {
            localStorage.setItem(THEME_KEY, theme);
        }
    } catch {
        // Without storage the choice still holds until the page is reloaded.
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
