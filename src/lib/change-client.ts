import { CHANGE_ROUTES } from "@/change-types";
import type { ChangeRefusal, ChangeRequest, ChangeState } from "@/change-types";

const API_PATH = "/api";
/** The dev server is away for a moment when it starts itself again. */
const RETRY_DELAY_MS = 1000;
const NO_SERVER_MESSAGE = "The dev server doesn't answer. Check that `bun run dev` still runs.";

/** Calls `onState` with the state now and after each update, until `signal` ends it. */
export async function watchChange(
    onState: (state: ChangeState) => void,
    signal: AbortSignal,
): Promise<void> {
    while (!signal.aborted) {
        try {
            await readStates(onState, signal);
        } catch {
            // The server is gone, or `signal` ended this. The loop tells the two apart.
        }
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
}

async function readStates(
    onState: (state: ChangeState) => void,
    signal: AbortSignal,
): Promise<void> {
    const response = await fetch(API_PATH + CHANGE_ROUTES.watch, { method: "POST", signal });
    if (!response.ok || !response.body) return;
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
        const lines = (rest + part.value).split("\n");
        rest = lines.pop() ?? "";
        for (const line of lines) onState(JSON.parse(line));
    }
}

export type ChangeAction = Exclude<keyof typeof CHANGE_ROUTES, "watch">;

/** Returns why it was refused, or `null` when it worked. */
export async function sendAction(
    action: ChangeAction,
    body?: ChangeRequest,
): Promise<string | null> {
    try {
        const response = await fetch(API_PATH + CHANGE_ROUTES[action], {
            method: "POST",
            body: JSON.stringify(body),
        });
        if (response.ok) return null;
        const refusal: Partial<ChangeRefusal> = await response.json();
        return refusal.message ?? NO_SERVER_MESSAGE;
    } catch {
        return NO_SERVER_MESSAGE;
    }
}
