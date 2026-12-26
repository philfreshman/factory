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

/** Which models a person can choose, by the name that `claude --model` takes. */
export const MODELS = {
    "claude-fable-5-2": "Fable 5.2",
    "claude-opus-5-6": "Opus 5.6",
    "claude-sonnet-5-6": "Sonnet 5.6",
    "claude-haiku-5-5": "Haiku 5.5",
} as const;

/** How much a model thinks, by the name that `claude --effort` takes. */
export const EFFORTS = {
    low: "Low",
    medium: "Medium",
    high: "High",
    xhigh: "Extra high",
    max: "Max",
} as const;

export type Model = keyof typeof MODELS;
export type Effort = keyof typeof EFFORTS;

export interface ChangeRequest {
    request: string;
    model: Model;
    effort: Effort;
}

/** The body of every answer that isn't a success. */
export interface ChangeRefusal {
    message: string;
}
