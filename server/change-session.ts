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
}

const NOTHING: ChangeState = { status: "idle", entries: [], diff: "" };

/** What a session knows. Apart from its code, so that newer code can go on with it. */
export interface ChangeMemory {
    state: ChangeState;
    run?: ClaudeRun;
    isCancelled: boolean;
    /** The session of Claude Code, which knows the conversation so far. */
    sessionId?: string;
    before?: Snapshot;
    /** Missing if the files couldn't be compared. */
    after?: Snapshot;
    /** Starting and discarding take a moment, in which nothing else may begin. */
    isBusy: boolean;
    watchers: Set<(state: ChangeState) => void>;
}

export const createChangeMemory = (): ChangeMemory => ({
    state: NOTHING,
    isCancelled: false,
    isBusy: false,
    watchers: new Set(),
});

export function createChangeSession(root: string, memory = createChangeMemory()): ChangeSession {
    const update = (changes: Partial<ChangeState>): void => {
        memory.state = { ...memory.state, ...changes };
        for (const watcher of memory.watchers) watcher(memory.state);
    };
    const add = (entry: ChangeEntry): void => update({ entries: [...memory.state.entries, entry] });

    const requireReview = (): void => {
        if (memory.isBusy || memory.state.status !== "review")
            throw new Refusal("There is no change to decide.");
    };
    const alone = async (action: () => Promise<void>): Promise<void> => {
        memory.isBusy = true;
        try {
            await action();
        } finally {
            memory.isBusy = false;
        }
    };
    const end = (outcome: ChangeState["outcome"]): void => {
        memory.sessionId = undefined;
        memory.before = undefined;
        memory.after = undefined;
        update({ ...NOTHING, outcome });
    };

    const prepare = async (): Promise<void> => {
        if (memory.state.status === "idle") {
            memory.before = await takeCleanSnapshot(root);
        } else if (memory.after) {
            await requireUnchanged(root, memory.after);
        }
    };
    const onEvent = (event: ClaudeEvent): void => {
        if (event.type === "session") memory.sessionId = event.id;
        else if (event.type === "result")
            update({ entries: withResult(memory.state.entries, event) });
        else add({ kind: event.type, text: event.text });
    };
    const finish = async (problem: string | undefined): Promise<void> => {
        memory.run = undefined;
        if (memory.isCancelled) add({ kind: "problem", text: "You cancelled this." });
        else if (problem !== undefined) add({ kind: "problem", text: problem });
        try {
            if (!memory.before) return;
            memory.after = await takeSnapshot(root);
            update({ diff: await diffBetween(root, memory.before, memory.after) });
        } catch (error) {
            memory.after = undefined;
            add({ kind: "problem", text: `The changes can't be shown: ${String(error)}` });
        } finally {
            update({ status: "review" });
        }
    };

    return {
        watch(onState) {
            memory.watchers.add(onState);
            onState(memory.state);
            return () => memory.watchers.delete(onState);
        },
        async start(request) {
            if (memory.isBusy || memory.state.status === "running") {
                throw new Refusal("Claude Code already works on a change. Wait or cancel it.");
            }
            await alone(async () => {
                await prepare();
                memory.isCancelled = false;
                const entries: ChangeEntry[] = [
                    ...memory.state.entries,
                    { kind: "request", text: request.request },
                ];
                update({ status: "running", entries, diff: "", outcome: undefined });
                memory.run = startClaude({ root, request, sessionId: memory.sessionId, onEvent });
                void memory.run.problem.then(finish);
            });
        },
        cancel() {
            if (!memory.run) throw new Refusal("Claude Code doesn't work on a change right now.");
            memory.isCancelled = true;
            memory.run.cancel();
        },
        keep() {
            requireReview();
            end(memory.state.diff === "" ? undefined : "kept");
        },
        async discard() {
            requireReview();
            await alone(async () => {
                if (!memory.before || !memory.after) {
                    throw new Refusal("The app doesn't know what changed. Undo it with git.");
                }
                await revert(root, memory.before, memory.after);
                end("discarded");
            });
        },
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
