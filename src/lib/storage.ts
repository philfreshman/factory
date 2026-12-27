/** What the app remembers in this browser. If the browser blocks storage, it starts as if it were new. */

export function readStored(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function store(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Without storage the choice still holds until the page is reloaded.
    }
}

export function forget(key: string): void {
    try {
        localStorage.removeItem(key);
    } catch {
        // Nothing was stored.
    }
}
