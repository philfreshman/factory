// Writes down what happens in a run of the factory: which stage starts for which issue, how it ends, what
// its agent pushed meanwhile, what it used, and how the queue looks. Claude Code runs it by itself, so no
// agent has to remember to report. Only the tokens come from the mod `show-progress`, because Claude Code
// gives them to no hook, and the output in a transcript is a placeholder. It adds lines to `~/.claude/factory/runs/<owner>/<repo>/<session>.jsonl`, one file
// for each run, which the mod `show-progress` reads. It never stops a run: whatever goes wrong here is
// ignored.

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
import { findAttempt, findNewPullRequest, findPullRequest, findPush } from "./published-work.mjs";
import { readTokens } from "./usage.mjs";

/** @typedef {import("./blueprint.mjs").Stage} Stage */
/** @typedef {import("./progress.mjs").LogLine} LogLine */
/** @typedef {import("./progress.mjs").QueuedIssue} QueuedIssue */
/** @typedef {import("./progress.mjs").Slice} Slice */

/**
 * An issue, or the pull request that takes its place.
 * @typedef {{ url: string, owner: string, repo: string, number: number }} Issue
 */

/**
 * A line for the logbook of an issue's repository.
 * @typedef {{ issue: Issue | undefined, line: Omit<LogLine, "time"> }} Entry
 */

/**
 * What Claude Code hands to a hook, or the mod in its place, as far as it matters here.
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
 * @property {import("./usage.mjs").TurnUsage} [usage] Only from the mod.
 */

/** The coordinator keeps the queue in this file. The skill `deliver` says how it is written. */
const NOTES_FILE = "factory-run.md";
/** The folder beside the transcripts where Claude Code keeps the memory of a project. */
const MEMORY_FOLDER = "memory";
/** The prompt of an orchestrator names this file, and the notes are beside it. */
const WATCH_LIST_PATH = /(?:~|[A-Za-z]:)?[\\/][^\s`"'()<>]*factory-watch-list\.md/;
const HOME_PREFIX = /^~(?=[\\/])/;
/** The result of a delivery that only lacks the merge by a human. */
const READY = "ready";
/** The stage that cuts a big issue into slices. */
const PLAN = "plan";
/** One slice in the report of the planner, such as `1. next: Store the notes`. */
const SLICE_ENTRY = /^\d+\. [*`]*(merged|next|later)[*`]*:[*`]* +(.+)$/gm;
/** Only a plan has steps. A planner can also end with a short message after it. */
const STEPS_LABEL = /^[^\w\n]*steps\b[^\w\n]*(?::|$)/im;
/** What the orchestrator says is left of the issue, up to the first word, such as `- **Left:** nothing`. */
const LEFT_ENTRY = /^[^\w\n]*left[^\w\n]*:\W*(\w+)/im;
const NOTHING_LEFT = /^(?:nothing|none)$/i;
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
/** The mod sends this one, by the name that the event has there. */
const TURN_END = "turn.complete";
/** A prompt stands at the start of a transcript, which can grow to many megabytes. */
const TRANSCRIPT_HEAD_BYTES = 1024 * 1024;

/**
 * The lines that an event adds to the logbook, without their time.
 * @param {HookInput} input
 * @returns {Entry[]}
 */
export function describeEvent(input) {
    // Most events are commands, and they need no blueprint.
    if (input.tool_name === COMMAND_TOOL) return describeCommand(input);
    const blueprint = new URL("../factory.yaml", import.meta.url);
    const stages = readStages(readFileSync(blueprint, "utf8"));
    if (input.hook_event_name === TURN_END) return describeUsage(input, stages);
    const entry = describeStep(input, stages);
    const missed =
        entry?.line.event === "queue" ? undefined : describeMissedQueue(input, stages, entry);
    // The queue comes first, because the notes are older than the event.
    return [missed, entry].filter((one) => one !== undefined);
}

/**
 * What an event tells about the stages or the queue.
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @returns {Entry | undefined}
 */
function describeStep(input, stages) {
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
    const { agent_id: agent } = input;
    const work = findWork(input, stages);
    if (!work) return undefined;
    const { issue, stage } = work;
    const result = findResult(report, stage.results);
    // The human reads the reason in the panel, once the issue is left to them.
    const isReady = stage.id === DELIVERY && result === READY;
    const reason = isReady ? findReason(report, stage.reasons) : undefined;
    const isMoreLeft = isReady ? findIsMoreLeft(report) : undefined;
    const pr = STAGES_WITH_PULL_REQUEST.has(stage.id) ? findPullRequest(report, issue) : undefined;
    const slices = stage.id === PLAN ? findSlices(report) : undefined;
    return {
        issue,
        line: {
            issue: issue.number,
            stage: stage.id,
            event: "end",
            result,
            reason,
            isMoreLeft,
            agent,
            pr,
            slices,
        },
    };
}

/**
 * What one turn of an agent used. The skills of the orchestrator run in its own turn, so their tokens are
 * part of Delivery.
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @returns {Entry[]}
 */
function describeUsage(input, stages) {
    const { agent_id: agent, usage } = input;
    const work = usage && findWork(input, stages);
    if (!work) return [];
    const { issue, stage } = work;
    const { model } = usage;
    const tokens = readTokens(usage);
    return [
        {
            issue,
            line: { issue: issue.number, stage: stage.id, event: "usage", agent, model, tokens },
        },
    ];
}

/**
 * The issue and the stage that an agent works on.
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @returns {{ issue: Issue, stage: Stage } | undefined}
 */
function findWork(input, stages) {
    const candidates = stages.filter((stage) => isNamed(input.agent_type, stage.worker));
    if (candidates.length === 0) return undefined;
    const issue = issueOfAgent(input, input.agent_id);
    if (!issue) return undefined;
    // Triage works in two stages, so the one that started last for this issue is meant.
    const start = readLog(logPath(issue, input.session_id)).findLast(
        (line) =>
            line.event === "start" &&
            line.issue === issue.number &&
            candidates.some(({ id }) => id === line.stage),
    );
    const stage = candidates.find(({ id }) => id === start?.stage);
    return stage && { issue, stage };
}

/**
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @returns {Entry | undefined}
 */
function describeQueue(input, stages) {
    const file = textOf(input.tool_input?.file_path);
    if (basename(file) !== NOTES_FILE) return undefined;
    return readQueue(resolve(input.cwd ?? "", file), stages);
}

/**
 * @param {string} notes The path of the file.
 * @param {Stage[]} stages
 * @returns {Entry}
 */
function readQueue(notes, stages) {
    const results = stages.find(({ id }) => id === DELIVERY)?.results ?? [];
    const { isEnded, issues } = readNotes(readFileSync(notes, "utf8"), results);
    const issue = findIssue(`Issue: ${issues[0]?.url}`);
    return { issue, line: { event: "queue", isEnded, issues, notes } };
}

/**
 * Notes that are missing or can't be read must not keep the event itself out of the logbook.
 * @param {string} notes The path of the file.
 * @param {Stage[]} stages
 * @returns {Entry | undefined}
 */
function tryReadQueue(notes, stages) {
    try {
        return readQueue(notes, stages);
    } catch {
        return undefined;
    }
}

/**
 * The queue as the notes have it now, if the logbook doesn't know it yet. The coordinator can also change
 * them with a command, which no hook recognizes for certain, so every other step looks at them again.
 * @param {HookInput} input
 * @param {Stage[]} stages
 * @param {Entry | undefined} entry What the event itself adds.
 * @returns {Entry | undefined}
 */
function describeMissedQueue(input, stages, entry) {
    const log = findLogOf(entry, input);
    if (!log) return undefined;
    const lines = readLog(log);
    const last = lines.findLast(({ event }) => event === "queue");
    const found = listNotes(input, last?.notes)
        .flatMap((path) => tryReadQueue(path, stages) ?? [])
        .find(
            ({ issue, line }) =>
                issue &&
                logPath(issue, input.session_id) === log &&
                isOfThisRun(line, lines, last, entry),
        );
    return found && !isSameQueue(found.line, last) ? found : undefined;
}

/**
 * Where the notes can be, the most certain place first.
 * @param {HookInput} input
 * @param {string | undefined} known Where they were before.
 */
function listNotes({ tool_input: toolInput, transcript_path: transcript }, known) {
    const watchList = WATCH_LIST_PATH.exec(textOf(toolInput?.prompt))?.[0];
    const besideWatchList =
        watchList && join(dirname(watchList.replace(HOME_PREFIX, homedir())), NOTES_FILE);
    const inMemory = join(dirname(transcript), MEMORY_FOLDER, NOTES_FILE);
    return [besideWatchList, known, inMemory].filter((path) => path !== undefined);
}

/**
 * The notes of an earlier run stay in their place, and another session can write its own there. So they
 * have to name an issue that this run is about, and can only end a run that this session has seen.
 * @param {Entry["line"]} queue
 * @param {LogLine[]} lines
 * @param {LogLine | undefined} last The last queue among them.
 * @param {Entry | undefined} entry
 */
function isOfThisRun({ isEnded, issues = [] }, lines, last, entry) {
    if (isEnded && last?.isEnded !== false) return false;
    // What came after the end of a run belongs to the next one.
    const before = last?.isEnded ? lines.slice(lines.indexOf(last) + 1) : lines;
    const known = new Set([
        entry?.line.issue,
        ...before.flatMap((line) => [line.issue, ...(line.issues ?? []).map(numberOf)]),
    ]);
    return issues.some((issue) => known.has(issue.number));
}

/** @param {QueuedIssue} issue */
function numberOf({ number }) {
    return number;
}

/**
 * @param {Entry["line"]} queue
 * @param {LogLine | undefined} last
 */
function isSameQueue({ isEnded, issues }, last) {
    return JSON.stringify([isEnded, issues]) === JSON.stringify([last?.isEnded, last?.issues]);
}

/**
 * What an agent of the factory published with a command: a push, a pull request, or both.
 * @param {HookInput} input
 * @returns {Entry[]}
 */
function describeCommand(input) {
    if (!input.agent_type?.startsWith(PLUGIN_PREFIX)) return [];
    const attempt = findAttempt(textOf(input.tool_input?.command), input.cwd);
    const issue = attempt && issueOfAgent(input, input.agent_id);
    if (!issue) return [];
    const lines = readLog(logPath(issue, input.session_id)).filter(
        (line) => line.issue === issue.number,
    );
    const push = findPush(attempt.pushFolders, lines);
    const pr = attempt.hasPullRequest
        ? findNewPullRequest(outputOf(input), issue, lines)
        : undefined;
    // Without a stage, so that a panel from before these lines skips them.
    const work = { issue: issue.number, agent: input.agent_id };
    /** @type {Entry[]} */
    const entries = [];
    if (push) {
        entries.push({ issue, line: { ...work, event: "push", pushedAt: formatTime(push) } });
    }
    if (pr) entries.push({ issue, line: { ...work, event: "pull-request", pr } });
    return entries;
}

/**
 * What a command printed, also one that ended red.
 * @param {HookInput} input
 */
function outputOf({ tool_response: response, error }) {
    const { stdout } = /** @type {{ stdout?: unknown }} */ (response ?? {});
    return `${textOf(stdout)}\n${textOf(error)}`;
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
 * The slices that a plan cuts its issue into.
 * @param {string} report
 * @returns {Slice[] | undefined} Empty if the issue is one pull request, and undefined without a plan.
 */
export function findSlices(report) {
    const slices = [...report.matchAll(SLICE_ENTRY)].map(([, state, title = ""]) => ({
        title: title.trim(),
        isMerged: state === "merged",
    }));
    if (slices.length > 1) return slices;
    return STEPS_LABEL.test(report) ? [] : undefined;
}

/**
 * Whether more of the issue follows after the pull request of this delivery.
 * @param {string} report
 * @returns {boolean | undefined} Undefined if the report doesn't say it.
 */
export function findIsMoreLeft(report) {
    const word = LEFT_ENTRY.exec(report)?.[1];
    return word === undefined ? undefined : !NOTHING_LEFT.test(word);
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
 * @param {Entry | undefined} entry
 * @param {HookInput} input
 */
function findLogOf(entry, { session_id: session }) {
    return entry?.issue ? logPath(entry.issue, session) : findLog(session);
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
    for (const entry of describeEvent(input)) write(entry, input);
}

/**
 * @param {Entry} entry
 * @param {HookInput} input
 */
function write(entry, input) {
    const path = findLogOf(entry, input);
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
