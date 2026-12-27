// What the mod `show-progress` keeps while a session runs, and draws.

export type IssueStatus = "queued" | "running" | "stopped" | "waiting" | "finished";

/** One stage of an issue. */
export type Step = { name: string; state: "finished" | "skipped" | "running" | "ahead" };

export type IssueView = {
    number: number;
    /** Empty if the notes of the run don't name it. */
    title: string;
    url: string;
    pr?: string;
    status: IssueStatus;
    text: string;
    steps: Step[];
};

export type View = {
    /** The row above the message box. Without it, nothing goes on and nothing waits for the human. */
    row?: string;
    isGoingOn: boolean;
    issues: IssueView[];
};

declare module "claude-code" {
    interface PluginState {
        factory: {
            view: Shaped<View | null>;
            /** The row that the human has hidden. Another one shows again. */
            hiddenRow: string | null;
        };
    }
}
