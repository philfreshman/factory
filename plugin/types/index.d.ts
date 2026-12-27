// What the mod `show-progress` keeps while a session runs, and draws.

/**
 * `paused` means that nobody is at work in the session. `stopped` means that the run went on with the
 * next issue, although this one had no result.
 */
export type IssueStatus = "queued" | "running" | "paused" | "stopped" | "waiting" | "finished";

/** One stage of an issue, or of the run. */
export type Step = {
    id: string;
    name: string;
    /** `waiting` means that it goes on when the human has answered or done something. */
    state: "finished" | "skipped" | "running" | "paused" | "waiting" | "ahead";
    /** How long it took in all rounds together. */
    time?: string;
    rounds: number;
    result?: string;
};

/** What the live graph shows on the blueprint. */
export type Graph = {
    /** Every stage. One without a step belongs to the issues, while the graph is about the run. */
    steps: Step[];
    /** How often each transition was taken, by its id, such as `review->implement`. */
    taken: Record<string, number>;
};

export type IssueView = {
    number: number;
    /** Empty if the notes of the run don't name it. */
    title: string;
    url: string;
    pr?: string;
    status: IssueStatus;
    /** The stage it is at, or what became of it. */
    headline: string;
    detail?: string;
    /** In the current stage while it runs, and for the whole issue after that. */
    time?: string;
    steps: Step[];
    /** Missing until an orchestrator has the issue. */
    graph?: Graph;
};

export type Summary = {
    /** What holds the run up. */
    alert?: string;
    text: string;
    time: string;
    done: number;
    waiting: number;
    total: number;
};

export type View = {
    /** The row above the message box. Without it, nothing goes on and nothing waits for the human. */
    row?: string;
    isGoingOn: boolean;
    summary: Summary;
    /** A stage that looks at several issues at once. */
    outerStage?: string;
    /** Where the run is while no orchestrator is at work, such as in Clarify or Batch recap. */
    graph?: Graph;
    issues: IssueView[];
};

declare module "claude-code" {
    interface PluginState {
        factory: {
            view: Shaped<View | null>;
            /** The row that the human has hidden. Another one shows again. */
            hiddenRow: string | null;
            /** The numbers of the issues whose stages are unfolded in the panel. */
            unfolded: number[];
        };
    }
}
