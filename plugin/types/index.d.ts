// What the mod `show-progress` keeps while a session runs, and draws.

/**
 * `paused` means that nobody is at work in the session. `stopped` means that the run went on with the
 * next issue, although this one had no result.
 */
export type IssueStatus = "queued" | "running" | "paused" | "stopped" | "waiting" | "finished";

/** The names of the colors that `factory.yaml` gives the stages. */
export type StageColor = "blue" | "orange" | "pink" | "purple" | "green" | "teal";

/** One stage of an issue. */
export type Step = {
    id: string;
    name: string;
    color?: StageColor;
    state: "finished" | "skipped" | "running" | "paused" | "ahead";
    /** How long it took in all rounds together. */
    time?: string;
    rounds: number;
    result?: string;
};

/** One time that a stage ran. Going back to a stage makes another round. */
export type RoundView = {
    /** The id of the stage. */
    stage: string;
    /** With its round from the second one on, such as `Review, round 2`. */
    name: string;
    color?: StageColor;
    round: number;
    /** In milliseconds. */
    start: number;
    /** The time of day, such as `19:04`. */
    from: string;
    /** Missing while it runs. */
    to?: string;
    time: string;
    result?: string;
};

/** One of the small pull requests that a big issue is cut into. */
export type SliceView = {
    title: string;
    /** `current` is the one that is being built, or comes next. */
    state: "merged" | "current" | "later";
    /** Also there while the merge is left to the human. Missing if another session merged it. */
    pr?: string;
};

/** What the human has to do for an issue. */
export type Task = {
    text: string;
    /** The label of the link that leads to it. */
    action: string;
    url: string;
    /** Whether the run has to take the issue up again after that. */
    isToContinue: boolean;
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
    /** What goes on within its stage, such as `PR #153, last push 10:49 · Active now`. */
    activity?: string;
    /** In the current stage while it runs, and for the whole issue after that. */
    time?: string;
    /** Empty until an orchestrator has the issue. */
    steps: Step[];
    /** The rounds of these stages, in the order they started. */
    rounds: RoundView[];
    task?: Task;
    /** Empty if the issue is one pull request, or the plan is not written yet. */
    slices: SliceView[];
};

export type Summary = {
    /** What holds the run up. */
    alert?: string;
    /** Such as `1 of 3 merged`. */
    progress: string;
    /** Such as `1 needs you`. Missing if nothing does. */
    request?: string;
    time: string;
    done: number;
    waiting: number;
    total: number;
};

export type View = {
    /** The row above the message box. Without it, nothing goes on and nothing waits for the human. */
    row?: string;
    isGoingOn: boolean;
    isEnded: boolean;
    /** Such as `owner/repo`. */
    repository: string;
    summary: Summary;
    /** A stage that looks at several issues at once. */
    outerStage?: string;
    issues: IssueView[];
};

/** What the human has chosen to see in the panel. */
export type Choices = {
    /** Without one, the panel follows the current issue. */
    issue: number | null;
    /** The only stage that the history shows. */
    stage: string | null;
    /** What a narrow panel shows. A wide one has room for all of it. */
    tab: "run" | "issue" | "merged";
};

declare module "claude-code" {
    interface PluginState {
        factory: {
            view: Shaped<View | null>;
            /** The row that the human has hidden. Another one shows again. */
            hiddenRow: string | null;
            choices: Shaped<Choices>;
        };
    }
}
