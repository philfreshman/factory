import type { Viewport } from "@xyflow/react";
import { forget, readStored, store } from "@/lib/storage";

/** The zoom and position that a person chose. While there is none, the graph is fitted to the window. */
export interface RememberedView {
    read: () => Viewport | null;
    save: (view: Viewport) => void;
    forget: () => void;
}

export function rememberedView(key: string): RememberedView {
    return {
        read: () => parseView(readStored(key, "sessionStorage")),
        save: ({ x, y, zoom }) => store(key, JSON.stringify({ x, y, zoom }), "sessionStorage"),
        forget: () => forget(key, "sessionStorage"),
    };
}

function parseView(stored: string | null): Viewport | null {
    if (stored === null) return null;
    try {
        const view: unknown = JSON.parse(stored);
        return isView(view) ? view : null;
    } catch {
        return null;
    }
}

function isView(value: unknown): value is Viewport {
    if (typeof value !== "object" || value === null) return false;
    const { x, y, zoom } = value as Partial<Viewport>;
    return [x, y, zoom].every(Number.isFinite);
}
