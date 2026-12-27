import { spawn } from "node:child_process";
import type { ChangeRequest } from "../src/change-types.ts";
import { PLUGIN_FOLDER } from "../src/plugin-names.ts";
import { type ClaudeEvent, readClaudeEvents } from "./claude-events.ts";

const COMMAND = "claude";
const SKILL = "/change-factory";
const CHECK_COMMAND = "bun run check:factory";
/** The factory and the tests of its hooks. Other files can run before the person has seen the diff. */
const EDITABLE_FOLDERS = [PLUGIN_FOLDER, "test"];
const ALLOWED_TOOLS = [
    ...EDITABLE_FOLDERS.map((folder) => `Edit(/${folder}/**)`),
    `Bash(${CHECK_COMMAND})`,
];
/** The commands of git that change files, commits or branches. */
const WRITING_GIT_COMMANDS = [
    "add",
    "am",
    "apply",
    "branch",
    "checkout",
    "cherry-pick",
    "clean",
    "commit",
    "merge",
    "mv",
    "pull",
    "push",
    "rebase",
    "reset",
    "restore",
    "revert",
    "rm",
    "stash",
    "switch",
    "tag",
    "update-ref",
    "worktree",
];
/** Settings of the person can allow git, and only a denial is stronger. Options can stand in front. */
export const DENIED_TOOLS = WRITING_GIT_COMMANDS.flatMap((command) => [
    `Bash(git ${command} *)`,
    `Bash(git * ${command} *)`,
]);
/** Without this, Claude follows the person's own rules for git, and starts with a branch. */
const APP_INSTRUCTIONS =
    "An app started you. It shows the person your edits as a diff, and the person keeps or discards them there. You can edit files only in `plugin/` and `test/`. Leave the edits uncommitted, stay on the current branch, and run no git command that changes something. Nobody can approve a tool while you work. If you need a decision, end with the question.";
/** How long Claude Code may take to stop before it is killed. */
const STOP_TIMEOUT_MS = 5000;
/** The last part says what went wrong. */
const MAX_ERROR_LENGTH = 2000;
const NOT_FOUND = "ENOENT";

const MISSING_MESSAGE =
    "Claude Code wasn't found. Install it (https://code.claude.com), check that `claude` works in a terminal, and start `bun run dev` again from there.";
const SIGNED_OUT_MESSAGE =
    "Claude Code isn't signed in. Run `claude` in a terminal, type `/login`, and try again.";
/** The start of what Claude Code answers when nobody is signed in. */
const SIGNED_OUT = /^(?:Not logged in|Invalid API key)|\brun \/login\b/i;

export interface ClaudeRun {
    cancel: () => void;
    /** Ends the process at once, for when the server ends. */
    kill: () => void;
    /** Never rejects. Without a problem, it is `undefined`. */
    problem: Promise<string | undefined>;
}

interface ClaudeRunOptions {
    root: string;
    request: ChangeRequest;
    /** The session to go on with. */
    sessionId?: string;
    onEvent: (event: ClaudeEvent) => void;
}

/** The skill in front also keeps a request that starts with `-` from being read as an option. */
export function claudeArguments(
    { request, model, effort }: ChangeRequest,
    sessionId?: string,
): string[] {
    return [
        "-p",
        `${SKILL} ${request}`,
        "--model",
        model,
        "--effort",
        effort,
        "--output-format",
        "stream-json",
        "--verbose",
        "--permission-mode",
        // Denies what isn't allowed below. `acceptEdits` would allow edits in the whole repository.
        "dontAsk",
        "--allowedTools",
        ...ALLOWED_TOOLS,
        "--disallowedTools",
        ...DENIED_TOOLS,
        "--append-system-prompt",
        APP_INSTRUCTIONS,
        ...(sessionId === undefined ? [] : ["--resume", sessionId]),
    ];
}

/** Never throws, because a run that can't start has to end like any other. */
export function startClaude(options: ClaudeRunOptions): ClaudeRun {
    try {
        return runClaude(options);
    } catch (error) {
        // `spawn` reports only some errors as an event, and throws the others.
        const problem = Promise.resolve(describeStartError(error));
        return { cancel: () => {}, kill: () => {}, problem };
    }
}

function runClaude({ root, request, sessionId, onEvent }: ClaudeRunOptions): ClaudeRun {
    const child = spawn(COMMAND, claudeArguments(request, sessionId), {
        cwd: root,
        // Claude Code would wait for more input if it could get any.
        stdio: ["ignore", "pipe", "pipe"],
    });
    let result: Extract<ClaudeEvent, { type: "result" }> | undefined;
    let errorOutput = "";
    let stopTimer: NodeJS.Timeout | undefined;

    forEachLine(child.stdout, (line) => {
        for (const event of readClaudeEvents(line, root)) {
            if (event.type === "result") result = event;
            onEvent(event);
        }
    });
    child.stderr.setEncoding("utf8").on("data", (text: string) => {
        errorOutput = (errorOutput + text).slice(-MAX_ERROR_LENGTH);
    });

    const problem = new Promise<string | undefined>((resolve) => {
        child.once("error", (error) => resolve(describeStartError(error)));
        child.once("close", (code) => {
            clearTimeout(stopTimer);
            if (result) resolve(result.isError ? describeError(result.text) : undefined);
            else resolve(describeError(errorOutput.trim() || `It ended with code ${code}.`));
        });
    });
    return {
        cancel: () => {
            child.kill("SIGINT");
            stopTimer ??= setTimeout(() => child.kill("SIGKILL"), STOP_TIMEOUT_MS);
        },
        kill: () => void child.kill("SIGKILL"),
        problem,
    };
}

/** Not `node:readline`, which also ends a line at U+2028. JSON may contain that as it is. */
function forEachLine(stream: NodeJS.ReadableStream, onLine: (line: string) => void): void {
    let rest = "";
    stream.setEncoding("utf8");
    stream.on("data", (text: string) => {
        const lines = (rest + text).split("\n");
        rest = lines.pop() ?? "";
        for (const line of lines) onLine(line);
    });
    stream.on("end", () => onLine(rest));
}

function describeStartError(error: unknown): string {
    if (!(error instanceof Error)) return `Claude Code didn't start: ${String(error)}`;
    const isMissing = "code" in error && error.code === NOT_FOUND;
    return isMissing ? MISSING_MESSAGE : `Claude Code didn't start: ${error.message}`;
}

function describeError(text: string): string {
    return SIGNED_OUT.test(text) ? SIGNED_OUT_MESSAGE : `Claude Code failed: ${text}`;
}
