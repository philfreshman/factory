/** `localStorage` lasts, and `sessionStorage` ends with the tab. */
type StorageName = "localStorage" | "sessionStorage";

/** What the app remembers in this browser. If the browser blocks storage, it starts as if it were new. */

export function readStored(key: string, storage: StorageName = "localStorage"): string | null {
    try {
        return window[storage].getItem(key);
    } catch {
        return null;
    }
}

export function store(key: string, value: string, storage: StorageName = "localStorage"): void {
    try {
        window[storage].setItem(key, value);
    } catch {
        // Without storage the choice still holds until the page is reloaded.
    }
}

export function forget(key: string, storage: StorageName = "localStorage"): void {
    try {
        window[storage].removeItem(key);
    } catch {
        // Nothing was stored.
    }
}
