import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { LogLine } from "../plugin/hooks/progress.mjs";
import { findResult, formatTime, readNotes } from "../plugin/hooks/record-progress.mjs";

const HOOK = fileURLToPath(new URL("../plugin/hooks/record-progress.mjs", import.meta.url));
const SESSION = "02a71ff6";
const ISSUE = "https://github.com/owner/repo/issues/64";
const ISSUE_LINE = `Issue: ${ISSUE}`;
const ORCHESTRATOR = { agent_id: "a1", agent_type: "factory:orchestrator" };

let home: string;
beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "factory-progress-"));
});
afterEach(() => rmSync(home, { recursive: true }));

function run(input: string) {
    return spawnSync("node", [HOOK], {
        encoding: "utf8",
        input,
        env: { ...process.env, HOME: home, USERPROFILE: home },
    });
}

function send(input: object): void {
    const base = { session_id: SESSION, transcript_path: join(home, `${SESSION}.jsonl`) };
    const { status, stdout, stderr } = run(JSON.stringify({ ...base, ...input }));
    expect({ status, stdout, stderr }).toEqual({ status: 0, stdout: "", stderr: "" });
}

function callTool(tool_name: string, tool_input: object, caller: object = {}): void {
    send({ hook_event_name: "PreToolUse", tool_name, tool_input, ...caller });
}

function stop(agent_id: string, worker: string, last_assistant_message: string): void {
    const agent_type = `factory:${worker}`;
    send({ hook_event_name: "SubagentStop", agent_id, agent_type, last_assistant_message });
}

/** Claude Code writes down what each subagent was told. */
function writePrompt(agent: string, content: string): void {
    const path = join(home, SESSION, "subagents", `agent-${agent}.jsonl`);
    mkdirSync(dirname(path), { recursive: true });
    const lines = [{ type: "attachment" }, { type: "user", message: { role: "user", content } }];
    writeFileSync(path, lines.map((line) => `${JSON.stringify(line)}\n`).join(""));
}

/** As a script does it, which no hook sees. The transcript of the session is in the same folder. */
function writeNotesUnseen(notes: string, folder = join(home, "memory")): void {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "factory-run.md"), notes);
}

function writeNotes(notes: string): void {
    writeNotesUnseen(notes, home);
    const tool_input = { file_path: "./factory-run.md" };
    send({ hook_event_name: "PostToolUse", tool_name: "Write", tool_input, cwd: home });
}

const logPath = (repository = "owner/repo") =>
    join(home, ".claude", "factory", "runs", repository, `${SESSION}.jsonl`);

/** The recorded lines without their time. */
function readLog(): object[] {
    if (!existsSync(logPath())) return [];
    const lines = readFileSync(logPath(), "utf8").trimEnd().split("\n");
    return lines.map((line) => {
        const { time, ...rest } = JSON.parse(line);
        expect(time).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/);
        return rest;
    });
}

describe("a stage", () => {
    test("starts with its worker and ends with its report", () => {
        writePrompt("a2", `${ISSUE_LINE}\n\nThe plan`);
        const input = { subagent_type: "factory:implementer", prompt: `${ISSUE_LINE}\n\nThe plan` };
        callTool("Agent", input, ORCHESTRATOR);
        const pr = "https://github.com/owner/repo/pull/146";
        stop(
            "a2",
            "implementer",
            `- **Result:** \`pushed\`, \`feat/x\`, ${pr}\n- **Checks:** green`,
        );
        expect(readLog()).toEqual([
            { issue: 64, stage: "implement", event: "start" },
            { issue: 64, stage: "implement", event: "end", result: "pushed", agent: "a2", pr },
        ]);
    });

    test("is told apart by who starts it, when one worker has two", () => {
        writePrompt("a2", ISSUE_LINE);
        writePrompt("a3", ISSUE_LINE);
        const triage = { subagent_type: "factory:triage", prompt: ISSUE_LINE };
        callTool("Agent", triage);
        stop("a2", "triage", "**Verdict: `plan`.** It adds stored data.");
        callTool("Agent", triage, ORCHESTRATOR);
        stop("a3", "triage", "**Verdict: `implement`.**");
        expect(readLog()).toEqual([
            { issue: 64, stage: "clarify", event: "start" },
            { issue: 64, stage: "clarify", event: "end", result: "plan", agent: "a2" },
            { issue: 64, stage: "triage", event: "start" },
            { issue: 64, stage: "triage", event: "end", result: "implement", agent: "a3" },
        ]);
    });

    test("starts again when its worker gets a message", () => {
        writePrompt("a2", ISSUE_LINE);
        const input = { subagent_type: "factory:implementer", prompt: ISSUE_LINE };
        callTool("Agent", input, ORCHESTRATOR);
        stop("a2", "implementer", "**Result:** `pushed`");
        callTool("SendMessage", { to: "a2", message: "Findings" }, ORCHESTRATOR);
        expect(readLog().at(-1)).toEqual({
            issue: 64,
            stage: "implement",
            event: "start",
            agent: "a2",
        });
    });

    test("records why a human merges", () => {
        writePrompt("a1", ISSUE_LINE);
        callTool("Agent", { subagent_type: "factory:orchestrator", prompt: ISSUE_LINE });
        const report = "**Result:** `ready`\n\n**Reason:** `project rule`, see CLAUDE.md";
        stop("a1", "orchestrator", report);
        expect(readLog().at(-1)).toMatchObject({ result: "ready", reason: "project rule" });
        stop("a1", "orchestrator", "**Result:** `merged`. The reason: `deploys` nothing");
        expect(readLog().at(-1)).not.toHaveProperty("reason");
    });

    test("ends with the report that a worker hands back in auto mode", () => {
        writePrompt("a2", ISSUE_LINE);
        callTool("Agent", { subagent_type: "factory:reviewer", prompt: ISSUE_LINE }, ORCHESTRATOR);
        const reviewer = { agent_id: "a2", agent_type: "factory:reviewer" };
        callTool("SubagentHandback", { message: "**Verdict:** `changes`, 2 findings" }, reviewer);
        expect(readLog().at(-1)).toMatchObject({
            stage: "review",
            event: "end",
            result: "changes",
        });
    });

    test("can be a skill, which gets its issue from the orchestrator if it isn't named", () => {
        writePrompt("a1", ISSUE_LINE);
        callTool("Skill", { skill: "factory:recap", args: ISSUE_LINE }, ORCHESTRATOR);
        callTool("Skill", { skill: "factory:land" }, ORCHESTRATOR);
        expect(readLog()).toEqual([
            { issue: 64, stage: "recap", event: "start" },
            { issue: 64, stage: "land", event: "start" },
        ]);
    });

    test("belongs to no issue when a skill looks back at several", () => {
        writeNotes(`State: running\n\n1. [#64 Images](${ISSUE})`);
        callTool("Skill", { skill: "factory:recap" });
        expect(readLog().at(-1)).toEqual({ stage: "batch-recap", event: "start" });
    });
});

test("records the queue from the notes of the coordinator", () => {
    writeNotes(
        `State: running\n\n## Queue\n\n1. [#64 Manage [old] images](${ISSUE}): partly merged\n2. [#65 Add](https://github.com/owner/repo/issues/65): waits for #64`,
    );
    expect(readLog()).toEqual([
        {
            event: "queue",
            isEnded: false,
            issues: [
                { number: 64, title: "Manage [old] images", url: ISSUE, result: "partly merged" },
                { number: 65, title: "Add", url: "https://github.com/owner/repo/issues/65" },
            ],
            notes: join(home, "factory-run.md"),
        },
    ]);
});

describe("notes that were changed without Write or Edit", () => {
    const entry = (number: number, result = "") =>
        `1. [#${number} Title](https://github.com/owner/repo/issues/${number})${result}`;
    const notesOf = (state: string, ...entries: string[]) =>
        `State: ${state}\n\n${entries.join("\n")}`;
    const startDelivery = (prompt = ISSUE_LINE) =>
        callTool("Agent", { subagent_type: "factory:orchestrator", prompt });
    const endTurn = () => send({ hook_event_name: "Stop" });
    const readQueues = () =>
        readLog().flatMap((line) => {
            const { event, isEnded, issues = [] } = line as LogLine;
            if (event !== "queue") return [];
            return [{ isEnded, issues: issues.map(({ number, result }) => [number, result]) }];
        });

    test("are read before the next stage starts, with the issues that wait", () => {
        writeNotesUnseen(notesOf("running", entry(64), entry(70), entry(71)));
        startDelivery();
        expect(readLog()).toMatchObject([
            { event: "queue", issues: [{ number: 64 }, { number: 70 }, { number: 71 }] },
            { event: "start", issue: 64, stage: "delivery" },
        ]);
    });

    test("are read when a stage ends and when Claude stops, but only recorded if they are new", () => {
        writePrompt("a1", ISSUE_LINE);
        writeNotesUnseen(notesOf("running", entry(64)));
        startDelivery();
        stop("a1", "orchestrator", "**Result:** `merged`");
        endTurn();
        writeNotesUnseen(notesOf("running", entry(64, ": merged"), entry(70)));
        endTurn();
        endTurn();
        writeNotesUnseen(notesOf("ended", entry(64, ": merged"), entry(70, ": waiting")));
        endTurn();
        expect(readQueues()).toEqual([
            { isEnded: false, issues: [[64, undefined]] },
            {
                isEnded: false,
                issues: [
                    [64, "merged"],
                    [70, undefined],
                ],
            },
            {
                isEnded: true,
                issues: [
                    [64, "merged"],
                    [70, "waiting"],
                ],
            },
        ]);
    });

    test("are found beside the watch list that the prompt names", () => {
        writeNotesUnseen(notesOf("running", entry(64), entry(70)), join(home, "elsewhere"));
        startDelivery(
            `${ISSUE_LINE}\n\nWatch list: \`~/elsewhere/factory-watch-list.md\` (new and/or empty)`,
        );
        expect(readQueues()).toHaveLength(1);
    });

    test("are found where Write put them before", () => {
        writeNotes(notesOf("running", entry(64)));
        writeNotesUnseen(notesOf("running", entry(64), entry(70)), home);
        startDelivery();
        expect(readQueues()).toHaveLength(2);
    });

    test.each([
        ["of a run that ended before this one", notesOf("ended", entry(64, ": waiting"))],
        ["of a run with other issues", notesOf("running", entry(80))],
        [
            "of another repository",
            notesOf("running", "1. [#64 Title](https://github.com/owner/other/issues/64)"),
        ],
    ])("don't count if they are %s", (_name, notes) => {
        writeNotesUnseen(notes);
        startDelivery();
        endTurn();
        expect(readLog()).toEqual([{ issue: 64, stage: "delivery", event: "start" }]);
    });

    test("don't count if another session goes on after this one has ended", () => {
        writeNotes(notesOf("running", entry(64)));
        writeNotes(notesOf("ended", entry(64, ": waiting")));
        writeNotesUnseen(notesOf("running", entry(64)), home);
        endTurn();
        expect(readQueues()).toHaveLength(2);
    });

    test("are read when Claude stops in the second run of a session, until that one ends", () => {
        writeNotes(notesOf("running", entry(64)));
        writeNotes(notesOf("ended", entry(64, ": merged")));
        startDelivery("Issue: https://github.com/owner/repo/issues/80");
        writeNotesUnseen(notesOf("running", entry(80), entry(81)), home);
        endTurn();
        writeNotesUnseen(notesOf("ended", entry(80, ": merged"), entry(81, ": waiting")), home);
        endTurn();
        expect(readQueues().slice(2)).toEqual([
            {
                isEnded: false,
                issues: [
                    [80, undefined],
                    [81, undefined],
                ],
            },
            {
                isEnded: true,
                issues: [
                    [80, "merged"],
                    [81, "waiting"],
                ],
            },
        ]);
    });

    test("don't keep a stage from being recorded if they can't be read", () => {
        // Reading a folder fails for every user, also for one who may read all files.
        mkdirSync(join(home, "memory", "factory-run.md"), { recursive: true });
        startDelivery();
        expect(readLog()).toEqual([{ issue: 64, stage: "delivery", event: "start" }]);
    });
});

test("knows when the notes call the run ended", () => {
    expect(readNotes("State: ended", [])).toEqual({ isEnded: true, issues: [] });
});

describe("records nothing", () => {
    test.each([
        ["for another agent", { subagent_type: "Explore", prompt: ISSUE_LINE }],
        ["for a worker without an issue", { subagent_type: "factory:triage", prompt: "Look" }],
        [
            "for a repository whose name leads to another folder",
            {
                subagent_type: "factory:triage",
                prompt: "Issue: https://github.com/../../issues/1",
            },
        ],
    ])("%s", (_name, input) => {
        callTool("Agent", input);
        expect(existsSync(join(home, ".claude"))).toBe(false);
    });

    test("for a message to an agent that isn't one of the factory", () => {
        callTool("SendMessage", { to: "../../a2", message: "Go on" });
        expect(readLog()).toEqual([]);
    });
});

describe("never stops the run", () => {
    test.each(["", "no JSON", "{}", "null"])("with the input %j", (input) => {
        const { status, stdout, stderr } = run(input);
        expect({ status, stdout, stderr }).toEqual({ status: 0, stdout: "", stderr: "" });
    });

    test("when it can't write", () => {
        writeFileSync(join(home, ".claude"), "a file in the place of the folder");
        callTool("Agent", { subagent_type: "factory:triage", prompt: ISSUE_LINE });
    });
});

describe("finds the result", () => {
    const words = ["merged", "partly merged", "ready", "waiting"];
    test.each([
        ["- **Result:** `merged`, https://github.com/o/r/pull/1", "merged"],
        ["**Result: `partly merged`.**", "partly merged"],
        ["## Result\n\n`waiting`: a question is open", "waiting"],
        ["`ready`, only the merge is missing", "ready"],
        ["The result of the checks is red.\n\n**Result:** `waiting`", "waiting"],
        ["I wait for the checks before it is merged.", undefined],
        ["Merging now", undefined],
    ])("%s", (report, result) => {
        expect(findResult(report, words)).toBe(result);
    });
});

test("writes the local time with its distance to UTC", () => {
    const date = new Date("2026-12-27T18:09:05.209Z");
    expect(new Date(formatTime(date)).getTime()).toBe(Date.parse("2026-12-27T18:09:05Z"));
});
