import type { ChangeEntry, ChangeRequest, ChangeState } from "../src/change-types.ts";
import type { ClaudeEvent } from "./claude-events.ts";
import { type ClaudeRun, startClaude } from "./claude-process.ts";
import { Refusal } from "./refusal.ts";
import {
    diffBetween,
    requireUnchanged,
    revert,
    type Snapshot,
    takeCleanSnapshot,
    takeSnapshot,
} from "./working-tree.ts";

/** One change at a time: Claude Code makes it, and the person answers, keeps or discards it. */
export interface ChangeSession {
    /** Calls `onState` with the state now and after each update. Returns how to stop. */
    watch: (onState: (state: ChangeState) => void) => () => void;
    /** Starts a change, or goes on with the one in review. */
    start: (request: ChangeRequest) => Promise<void>;
    cancel: () => void;
    keep: () => void;
    discard: () => Promise<void>;
    /** Ends Claude Code at once, for when the server ends. */
    kill: () => void;
}

const NOTHING: ChangeState = { status: "idle", entries: [], diff: "" };

export function createChangeSession(root: string): ChangeSession {
    let state = NOTHING;
    let run: ClaudeRun | undefined;
    let isCancelled = false;
    /** The session of Claude Code, which knows the conversation so far. */
    let sessionId: string | undefined;
    let before: Snapshot | undefined;
    /** Missing if the files couldn't be compared. */
    let after: Snapshot | undefined;
    /** Starting and discarding take a moment, in which nothing else may begin. */
    let isBusy = false;
    const watchers = new Set<(state: ChangeState) => void>();

    const update = (changes: Partial<ChangeState>): void => {
        state = { ...state, ...changes };
        for (const watcher of watchers) watcher(state);
    };
    const add = (entry: ChangeEntry): void => update({ entries: [...state.entries, entry] });

    const requireReview = (): void => {
        if (isBusy || state.status !== "review") throw new Refusal("There is no change to decide.");
    };
    const alone = async (action: () => Promise<void>): Promise<void> => {
        isBusy = true;
        try {
            await action();
        } finally {
            isBusy = false;
        }
    };
    const end = (outcome: ChangeState["outcome"]): void => {
        sessionId = undefined;
        before = undefined;
        after = undefined;
        update({ ...NOTHING, outcome });
    };

    const prepare = async (): Promise<void> => {
        if (state.status === "idle") {
            before = await takeCleanSnapshot(root);
        } else if (after) {
            await requireUnchanged(root, after);
        }
    };
    const onEvent = (event: ClaudeEvent): void => {
        if (event.type === "session") sessionId = event.id;
        else if (event.type === "result") update({ entries: withResult(state.entries, event) });
        else add({ kind: event.type, text: event.text });
    };
    const finish = async (problem: string | undefined): Promise<void> => {
        run = undefined;
        if (isCancelled) add({ kind: "problem", text: "You cancelled this." });
        else if (problem !== undefined) add({ kind: "problem", text: problem });
        try {
            if (!before) return;
            after = await takeSnapshot(root);
            update({ diff: await diffBetween(root, before, after) });
        } catch (error) {
            after = undefined;
            add({ kind: "problem", text: `The changes can't be shown: ${String(error)}` });
        } finally {
            update({ status: "review" });
        }
    };

    return {
        watch(onState) {
            watchers.add(onState);
            onState(state);
            return () => watchers.delete(onState);
        },
        async start(request) {
            if (isBusy || state.status === "running") {
                throw new Refusal("Claude Code already works on a change. Wait or cancel it.");
            }
            await alone(async () => {
                await prepare();
                isCancelled = false;
                const entries: ChangeEntry[] = [
                    ...state.entries,
                    { kind: "request", text: request.request },
                ];
                update({ status: "running", entries, diff: "", outcome: undefined });
                run = startClaude({ root, request, sessionId, onEvent });
                void run.problem.then(finish);
            });
        },
        cancel() {
            if (!run) throw new Refusal("Claude Code doesn't work on a change right now.");
            isCancelled = true;
            run.cancel();
        },
        keep() {
            requireReview();
            end(state.diff === "" ? undefined : "kept");
        },
        async discard() {
            requireReview();
            await alone(async () => {
                if (!before || !after) {
                    throw new Refusal("The app doesn't know what changed. Undo it with git.");
                }
                await revert(root, before, after);
                end("discarded");
            });
        },
        kill: () => run?.kill(),
    };
}

/** The result repeats the last answer. After a failure it is shown as a problem instead. */
function withResult(
    entries: ChangeEntry[],
    { isError, text }: Extract<ClaudeEvent, { type: "result" }>,
): ChangeEntry[] {
    const last = entries.at(-1);
    const isRepeated = last?.kind === "answer" && last.text === text;
    if (isError) return isRepeated ? entries.slice(0, -1) : entries;
    return isRepeated || text === "" ? entries : [...entries, { kind: "answer", text }];
}
