import { useCallback, useEffect, useState } from "react";

/** What changes, or how to tell it from the state now. */
type Changes<T> = Partial<T> | ((current: T) => Partial<T>);

/** State of this tab that survives a reload. `initial` has to be the same object each time. */
export function useStoredState<T extends object>(
    key: string,
    initial: T,
): [T, (changes: Changes<T>) => void] {
    const [value, setValue] = useState(() => ({ ...initial, ...readStored(key) }));
    const update = useCallback(
        (changes: Changes<T>) =>
            setValue((current) => ({
                ...current,
                ...(typeof changes === "function" ? changes(current) : changes),
            })),
        [],
    );
    useEffect(() => store(key, value), [key, value]);
    return [value, update];
}

function readStored(key: string): object {
    try {
        return JSON.parse(sessionStorage.getItem(key) ?? "{}");
    } catch {
        // The browser blocks storage for this site.
        return {};
    }
}

function store(key: string, value: object): void {
    try {
        sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Without storage the state still holds until the page is reloaded.
    }
}
