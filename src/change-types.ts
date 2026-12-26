// The change that Claude Code makes for the app. `server/` keeps it, and the app only shows it, so
// that it survives the reload of the page after each change of a file.

export type ChangeStatus =
    /** Nothing to decide, so a new change can start. */
    | "idle"
    /** Claude Code works. */
    | "running"
    /** Claude Code stopped. The person answers, keeps or discards. */
    | "review";

export type EntryKind = "request" | "answer" | "step" | "problem";

/** One line of the conversation. */
export interface ChangeEntry {
    kind: EntryKind;
    text: string;
}

export interface ChangeState {
    status: ChangeStatus;
    entries: ChangeEntry[];
    /** What changed since the start, as `git diff` writes it. Empty while Claude Code works. */
    diff: string;
    /** How the last change ended, until the next one starts. */
    outcome?: "kept" | "discarded";
}

/** Below `/api`. Each is a `POST`, because browsers send no `Origin` with a `GET` of the own page. */
export const CHANGE_ROUTES = {
    /** Answers with the state now and after each update, one JSON per line, without an end. */
    watch: "/watch",
    /** Starts a change, or goes on with the one in review. Takes a `ChangeRequest`. */
    start: "/change",
    cancel: "/cancel",
    keep: "/keep",
    discard: "/discard",
} as const;

export interface ChangeRequest {
    request: string;
}

/** The body of every answer that isn't a success. */
export interface ChangeRefusal {
    message: string;
}
