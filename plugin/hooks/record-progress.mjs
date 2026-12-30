// Writes down what happens in a run of the factory: which stage starts for which issue, how it ends, what
// its agent pushed meanwhile, and how the queue looks. Claude Code runs it by itself, so no agent has to remember to report. It adds
// lines to `~/.claude/factory/runs/<owner>/<repo>/<session>.jsonl`, one file for each run, which the mod
// `show-progress` reads. It never stops a run: whatever goes wrong here is ignored.

import { execFileSync } from "node:child_process";
import {
    appendFileSync,
    closeSync,
    mkdirSync,
    openSync,
    readdirSync,
    readFileSync,
    readSync,
    realpathSync,
    statSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DELIVERY, readStages } from "./blueprint.mjs";
import { fromProgram, splitCommands } from "./shell.mjs";

/** @typedef {import("./blueprint.mjs").Stage} Stage */
/** @typedef {import("./progress.mjs").LogLine} LogLine */
/** @typedef {import("./progress.mjs").QueuedIssue} QueuedIssue */

/**
 * An issue, or the pull request that takes its place.
 * @typedef {{ url: string, owner: string, repo: string, number: number }} Issue
 */

/**
 * A line for the logbook of an issue's repository.
 * @typedef {{ issue: Issue | undefined, line: Omit<LogLine, "time"> }} Entry
 */

/**
 * What Claude Code hands to a hook, as far as it matters here.
 * @typedef {object} HookInput
 * @property {string} session_id
 * @property {string} transcript_path
 * @property {string} hook_event_name
 * @property {string} [cwd]
 * @property {string} [agent_id]
 * @property {string} [agent_type]
 * @property {string} [agent_transcript_path]
 * @property {string} [last_assistant_message]
 * @property {string} [tool_name]
 * @property {Record<string, unknown>} [tool_input]
 * @property {unknown} [tool_response]
 * @property {string} [error] What a command printed that ended red.
 */

/** The coordinator keeps the queue in this file. The skill `deliver` says how it is written. */
const NOTES_FILE = "factory-run.md";
/** The result of a delivery that only lacks the merge by a human. */
const READY = "ready";
const PLUGIN_PREFIX = "factory:";
const ORCHESTRATOR = "orchestrator";

/** The reports of the other stages may name the pull requests of other issues. */
const STAGES_WITH_PULL_REQUEST = new Set(["implement", DELIVERY]);

const ISSUE_URL = String.raw`https:\/\/[\w.-]+\/([\w.-]+)\/([\w.-]+)\/(?:issues|pull)\/(\d+)`;
const ISSUE_LINE = new RegExp(`^Issue: (${ISSUE_URL})`, "m");
/** The same line inside JSON, where a line break is written as `\n`. */
const ISSUE_LINE_IN_JSON = new RegExp(String.raw`(?:"|\\n)Issue: (${ISSUE_URL})`);
const QUEUE_ENTRY = new RegExp(String.raw`^\d+\. \[#\d+ (.*)\]\((${ISSUE_URL})\)(?::\s*(.*))?$`);
const RUN_STATE = /^State: *(running|ended)\b/m;
const COMMAND_TOOL = "Bash";
/** Most commands are neither, and need no closer look. */
const MAY_PUBLISH = /\bpush\b|\bpr\b[^]*\bcreate\b/;
const GIT_OPTIONS_WITH_VALUE = new Set(["-C", "-c"]);
/** How git writes down a push that arrived, with its time in seconds. */
const PUSH_RECORD = /@\{(\d+)\} update by push/;
const GIT_TIMEOUT_MS = 5000;
const SECOND_MS = 1000;
/** A prompt stands at the start of a transcript, which can grow to many megabytes. */
const TRANSCRIPT_HEAD_BYTES = 1024 * 1024;

/**
 * The lines that an event adds to the logbook, without their time.
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @returns {Entry | undefined}
 */
export function describeEvent(input, stages) {
    const { hook_event_name: event, tool_name: tool } = input;
    if (event === "SubagentStop") {
        return describeEnd(input, textOf(input.last_assistant_message), stages);
    }
    // In auto mode a worker hands its report back with this tool, and its last message is another one.
    if (tool === "SubagentHandback") {
        return describeEnd(input, textOf(input.tool_input?.message), stages);
    }
    if (tool === "Agent" || tool === "Skill") return describeStart(input, stages);
    if (tool === "SendMessage") return describeReturn(input);
    if (tool === "Write" || tool === "Edit") return describeQueue(input, stages);
    return undefined;
}

/**
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @returns {Entry | undefined}
 */
function describeStart(input, stages) {
    const { subagent_type: agent, prompt, skill, args } = input.tool_input ?? {};
    const isInner = input.agent_type === PLUGIN_PREFIX + ORCHESTRATOR;
    const stage = stages.find(
        (candidate) =>
            candidate.isInner === isInner &&
            (isNamed(agent, candidate.worker) || isNamed(skill, candidate.skill)),
    );
    if (!stage) return undefined;
    const issue = findIssue(textOf(prompt ?? args)) ?? issueOfAgent(input, input.agent_id);
    // Outside of Delivery, a skill looks at several issues at once.
    if (!issue && (isInner || !stage.skill)) return undefined;
    return { issue, line: { issue: issue?.number, stage: stage.id, event: "start" } };
}

/**
 * Going back to a stage continues its worker with a message.
 * @param {HookInput} input
 * @returns {Entry | undefined}
 */
function describeReturn(input) {
    const agent = textOf(input.tool_input?.to);
    const issue = issueOfAgent(input, agent);
    if (!issue) return undefined;
    const last = readLog(logPath(issue, input.session_id)).findLast(
        (line) => line.agent === agent && line.stage,
    );
    if (!last?.stage) return undefined;
    return { issue, line: { issue: issue.number, stage: last.stage, event: "start", agent } };
}

/**
 * @param {HookInput} input
 * @param {string} report
 * @param {Stage[]} stages
 * @returns {Entry | undefined}
 */
function describeEnd(input, report, stages) {
    const { agent_id: agent, agent_type: type } = input;
    const candidates = stages.filter((stage) => isNamed(type, stage.worker));
    if (candidates.length === 0) return undefined;
    const issue = issueOfAgent(input, agent);
    if (!issue) return undefined;
    // Triage works in two stages, so the one that started last for this issue is meant.
    const start = readLog(logPath(issue, input.session_id)).findLast(
        (line) =>
            line.event === "start" &&
            line.issue === issue.number &&
            candidates.some(({ id }) => id === line.stage),
    );
    const stage = candidates.find(({ id }) => id === start?.stage);
    if (!stage) return undefined;
    const result = findResult(report, stage.results);
    // The human reads the reason in the panel, once the issue is left to them.
    const reason =
        stage.id === DELIVERY && result === READY ? findReason(report, stage.reasons) : undefined;
    const pr = STAGES_WITH_PULL_REQUEST.has(stage.id) ? findPullRequest(report, issue) : undefined;
    return {
        issue,
        line: { issue: issue.number, stage: stage.id, event: "end", result, reason, agent, pr },
    };
}

/**
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @returns {Entry | undefined}
 */
function describeQueue(input, stages) {
    const file = textOf(input.tool_input?.file_path);
    if (basename(file) !== NOTES_FILE) return undefined;
    const path = resolve(input.cwd ?? "", file);
    const results = stages.find(({ id }) => id === DELIVERY)?.results ?? [];
    const { isEnded, issues } = readNotes(readFileSync(path, "utf8"), results);
    const issue = findIssue(`Issue: ${issues[0]?.url}`);
    return { issue, line: { event: "queue", isEnded, issues } };
}

/**
 * What an agent of the factory published with a command: a push, a pull request, or both.
 * @param {HookInput} input
 * @returns {Entry[]}
 */
export function describeCommand(input) {
    const command = textOf(input.tool_input?.command);
    if (!input.agent_type?.startsWith(PLUGIN_PREFIX) || !MAY_PUBLISH.test(command)) return [];
    const { hasPush, hasPullRequest } = findPublishing(command);
    if (!hasPush && !hasPullRequest) return [];
    const issue = issueOfAgent(input, input.agent_id);
    if (!issue) return [];
    const lines = readLog(logPath(issue, input.session_id)).filter(
        (line) => line.issue === issue.number,
    );
    // Without a stage, so that a panel from before these lines skips them.
    const entry = { issue: issue.number, agent: input.agent_id };
    const pushedAt = hasPush ? findPush(input.cwd, lines) : undefined;
    const pr = hasPullRequest ? findNewPullRequest(input, issue, lines) : undefined;
    return [
        ...(pushedAt
            ? [{ issue, line: { ...entry, event: /** @type {const} */ ("push"), pushedAt } }]
            : []),
        ...(pr
            ? [{ issue, line: { ...entry, event: /** @type {const} */ ("pull-request"), pr } }]
            : []),
    ];
}

/** @param {string} command */
function findPublishing(command) {
    const programs = splitCommands(command).map(fromProgram);
    return {
        hasPush: programs.some(([program, ...args]) => {
            const word = args.find(
                (arg, index) =>
                    !arg.startsWith("-") && !GIT_OPTIONS_WITH_VALUE.has(args[index - 1] ?? ""),
            );
            return program === "git" && word === "push";
        }),
        hasPullRequest: programs.some(
            ([program, topic, action]) => program === "gh" && topic === "pr" && action === "create",
        ),
    };
}

/**
 * When the commit of the worktree was pushed, if this delivery did it and it isn't written down yet. Git
 * itself is asked, because `git push -q` prints nothing, and `git push | tail` is green when it failed.
 * @param {string | undefined} cwd
 * @param {LogLine[]} lines The ones of the issue.
 * @returns {string | undefined}
 */
function findPush(cwd, lines) {
    const delivery = lines.findLast(({ stage, event }) => stage === DELIVERY && event === "start");
    if (!cwd || !delivery) return undefined;
    const known = lines.findLast(({ event }) => event === "push")?.pushedAt;
    const branches = runGit(
        cwd,
        "for-each-ref",
        "--points-at=HEAD",
        "--format=%(refname)",
        "refs/remotes",
    );
    const pushes = branches
        .split("\n")
        .filter(Boolean)
        .map((branch) => runGit(cwd, "log", "-g", "-1", "--date=unix", "--format=%gd %gs", branch))
        .map((entry) => Number(PUSH_RECORD.exec(entry)?.[1] ?? 0) * SECOND_MS);
    const latest = Math.max(0, ...pushes);
    const isNew = latest >= Date.parse(delivery.time) && !(known && latest <= Date.parse(known));
    return isNew ? formatTime(new Date(latest)) : undefined;
}

/**
 * @param {string} cwd
 * @param {string[]} args
 * @returns {string} Empty if git can't answer, such as in a folder without a repository.
 */
function runGit(cwd, ...args) {
    try {
        return execFileSync("git", args, {
            cwd,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
            timeout: GIT_TIMEOUT_MS,
        });
    } catch {
        return "";
    }
}

/**
 * `gh pr create` prints the address on a line of its own, and none if it failed. The command as a whole
 * can still be red, when it also looks at checks that aren't done.
 * @param {HookInput} input
 * @param {Issue} issue
 * @param {LogLine[]} lines The ones of the issue.
 * @returns {string | undefined}
 */
function findNewPullRequest({ tool_response: response, error }, issue, lines) {
    const { stdout } = /** @type {{ stdout?: unknown }} */ (response ?? {});
    const output = `${textOf(stdout)}\n${textOf(error)}`.split(/\r?\n/);
    const pr = output.find((line) => findPullRequest(line, issue) === line.trim() && line.trim());
    return pr && !lines.some((line) => line.pr === pr.trim()) ? pr.trim() : undefined;
}

/**
 * @param {string} notes
 * @param {string[]} results
 * @returns {{ isEnded: boolean, issues: QueuedIssue[] }}
 */
export function readNotes(notes, results) {
    const issues = notes.split(/\r?\n/).flatMap((line) => {
        const [, title = "", url, , , number, state = ""] = QUEUE_ENTRY.exec(line.trim()) ?? [];
        if (!url) return [];
        return [{ number: Number(number), title, url, result: startingWord(state, results) }];
    });
    return { isEnded: RUN_STATE.exec(notes)?.[1] === "ended", issues };
}

/**
 * The verdict or the result that a report starts with.
 * @param {string} report
 * @param {string[]} words
 * @returns {string | undefined}
 */
export function findResult(report, words) {
    const [start = "", ...afterLabels] = report.split(/\b(?:verdict|result)\b/i);
    for (const text of [...afterLabels, start]) {
        const word = startingWord(text, words);
        if (word) return word;
    }
    return undefined;
}

/**
 * Why a human merges, from the line of the report that is called so.
 * @param {string} report
 * @param {string[]} words
 * @returns {string | undefined}
 */
export function findReason(report, words) {
    for (const text of report.split(/\breason\b/i).slice(1)) {
        const word = startingWord(text, words);
        if (word) return word;
    }
    return undefined;
}

/**
 * @param {string} text
 * @param {string[]} words
 * @returns {string | undefined}
 */
function startingWord(text, words) {
    const plain = text.replace(/^[\W_]+/, "").toLowerCase();
    return words.find((word) => plain.startsWith(word) && !/^\w/.test(plain.slice(word.length)));
}

/**
 * @param {string} report
 * @param {Issue} issue
 * @returns {string | undefined}
 */
function findPullRequest(report, { url, owner, repo }) {
    const start = `${new URL(url).origin}/${owner}/${repo}/pull/`;
    const [, rest] = report.split(start, 2);
    const number = /^\d+/.exec(rest ?? "")?.[0];
    return number && start + number;
}

/**
 * @param {string} text
 * @param {RegExp} [pattern]
 * @returns {Issue | undefined}
 */
export function findIssue(text, pattern = ISSUE_LINE) {
    const [, url, owner, repo, number] = pattern.exec(text) ?? [];
    if (!url || !owner || !repo) return undefined;
    // They become names of folders, and must not lead out of the one with the runs.
    if ([owner, repo].some((name) => /^\.+$/.test(name))) return undefined;
    return { url, owner, repo, number: Number(number) };
}

/**
 * The issue in the prompt that a subagent of this session was started with.
 * @param {HookInput} input
 * @param {string | undefined} agent
 * @returns {Issue | undefined}
 */
function issueOfAgent(input, agent) {
    if (!agent || !/^[\w-]+$/.test(agent)) return undefined;
    const path =
        (agent === input.agent_id && input.agent_transcript_path) ||
        join(input.transcript_path.replace(/\.jsonl$/, ""), "subagents", `agent-${agent}.jsonl`);
    return findIssue(readHead(path), ISSUE_LINE_IN_JSON);
}

/**
 * @param {string} path
 * @returns {string} Empty if there is no such file.
 */
function readHead(path) {
    let file;
    try {
        file = openSync(path, "r");
        const buffer = Buffer.alloc(TRANSCRIPT_HEAD_BYTES);
        return buffer.toString("utf8", 0, readSync(file, buffer));
    } catch {
        return "";
    } finally {
        if (file !== undefined) closeSync(file);
    }
}

/**
 * @param {unknown} name
 * @param {string | undefined} worker
 */
function isNamed(name, worker) {
    return worker !== undefined && name === PLUGIN_PREFIX + worker;
}

/** @param {unknown} value */
function textOf(value) {
    return typeof value === "string" ? value : "";
}

function runsFolder() {
    return join(homedir(), ".claude", "factory", "runs");
}

/**
 * @param {Issue} issue
 * @param {string} session
 */
function logPath({ owner, repo }, session) {
    return join(runsFolder(), owner, repo, `${session}.jsonl`);
}

/**
 * The file that this session wrote to last, for an event that names no issue.
 * @param {string} session
 * @returns {string | undefined}
 */
function findLog(session) {
    const name = `${session}.jsonl`;
    return readdirSync(runsFolder(), { recursive: true, encoding: "utf8" })
        .filter((path) => basename(path) === name)
        .map((path) => join(runsFolder(), path))
        .toSorted((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

/**
 * @param {string} path
 * @returns {LogLine[]}
 */
function readLog(path) {
    try {
        return readFileSync(path, "utf8")
            .split("\n")
            .filter(Boolean)
            .map((line) => JSON.parse(line));
    } catch {
        return [];
    }
}

/**
 * The local time with its distance to UTC, such as `2026-12-27T19:09:05+01:00`.
 * @param {Date} date
 */
export function formatTime(date) {
    const minutes = -date.getTimezoneOffset();
    const local = new Date(date.getTime() + minutes * 60_000).toISOString().slice(0, 19);
    const [hours, rest] = [Math.trunc(Math.abs(minutes) / 60), Math.abs(minutes) % 60];
    const offset = [hours, rest].map((part) => String(part).padStart(2, "0")).join(":");
    return `${local}${minutes < 0 ? "-" : "+"}${offset}`;
}

/** @param {HookInput} input */
function record(input) {
    if (input.tool_name === COMMAND_TOOL) {
        for (const entry of describeCommand(input)) write(entry, input);
        return;
    }
    const blueprint = new URL("../factory.yaml", import.meta.url);
    const entry = describeEvent(input, readStages(readFileSync(blueprint, "utf8")));
    if (entry) write(entry, input);
}

/**
 * @param {Entry} entry
 * @param {HookInput} input
 */
function write(entry, input) {
    const path = entry.issue ? logPath(entry.issue, input.session_id) : findLog(input.session_id);
    if (!path) return;
    mkdirSync(dirname(path), { recursive: true });
    const line = { time: formatTime(new Date()), ...entry.line };
    // One short write at the end of the file, so that lines of two hooks never mix.
    appendFileSync(path, `${JSON.stringify(line)}\n`);
}

/** Whether Node.js was started with this file, also through a linked folder, and not by a test. */
function isStartedDirectly() {
    const script = process.argv[1];
    return (
        script !== undefined &&
        realpathSync(script) === realpathSync(fileURLToPath(import.meta.url))
    );
}

if (isStartedDirectly()) {
    try {
        record(JSON.parse(readFileSync(0, "utf8")));
    } catch {
        // The logbook is only for looking at. The run matters more.
    }
}
