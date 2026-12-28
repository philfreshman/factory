// Works out from the lines of the logbook how a run of the factory stands: which issues are queued,
// running, waiting for the human or finished, and which stages each one went through. The mod
// `show-progress` draws it. It touches no files, because a mod has no access to Node.js.

import { DELIVERY } from "./blueprint.mjs";

/** @typedef {import("./blueprint.mjs").Stage} Stage */
/** @typedef {import("../types/index.d.ts").IssueStatus} IssueStatus */
/** @typedef {import("../types/index.d.ts").Step} Step */
/** @typedef {import("../types/index.d.ts").Graph} Graph */
/** @typedef {import("../types/index.d.ts").Summary} Summary */
/** @typedef {import("../types/index.d.ts").IssueView} IssueView */
/** @typedef {import("../types/index.d.ts").RoundView} RoundView */
/** @typedef {import("../types/index.d.ts").Task} Task */
/** @typedef {import("../types/index.d.ts").View} View */
/** @typedef {{ number: number, title: string, url: string, result?: string }} QueuedIssue */

/**
 * One line of the logbook. A `queue` line holds the notes of the coordinator. A `start` with an `agent`
 * continues that worker instead of starting a new one.
 * @typedef {object} LogLine
 * @property {string} time
 * @property {"start" | "end" | "queue"} event
 * @property {number} [issue]
 * @property {string} [stage]
 * @property {string} [result]
 * @property {string} [reason] Why a human merges.
 * @property {string} [agent]
 * @property {string} [pr]
 * @property {boolean} [isEnded]
 * @property {QueuedIssue[]} [issues]
 */

/**
 * One time that a stage ran, in milliseconds. It has no `end` while it runs.
 * @typedef {{ stage: string, round: number, start: number, end?: number, result?: string }} Round
 */

/**
 * How often a stage of an issue started, how long its ended rounds took, and how it ended last.
 * @typedef {object} Visit
 * @property {number} rounds
 * @property {number} since
 * @property {number} spent
 * @property {boolean} isRunning
 * @property {string} [result]
 * @property {Round} latest
 */

/**
 * @typedef {object} IssueProgress
 * @property {number} number
 * @property {string} title Empty if the notes don't name it.
 * @property {string} url
 * @property {string} [pr]
 * @property {IssueStatus} status
 * @property {string} [result]
 * @property {string} [reason] Why a human merges.
 * @property {string} [stage] The id of the stage it is at, or was at last.
 * @property {number} since When that stage started or ended, in milliseconds.
 * @property {Record<string, Visit>} visits By the id of the stage.
 * @property {Round[]} history What it went through, except for the delivery as a whole.
 */

/**
 * @typedef {object} RunProgress
 * @property {string} repository Such as `owner/repo`.
 * @property {IssueProgress[]} issues
 * @property {boolean} isEnded
 * @property {string} [stage] The id of an outer stage that looks at several issues at once.
 * @property {number} since When `stage` started, in milliseconds.
 * @property {Record<string, Visit>} visits To such stages since the last delivery, by their id.
 * @property {number} start When the run began, in milliseconds.
 * @property {number} lastEvent In milliseconds.
 * @property {Round[]} outerRounds The stages outside of Delivery. Clarify is one round for all issues.
 * @property {Round} [outerRound] The last of them, until something else starts.
 * @property {number} utcOffset How far the clock of the human is ahead of UTC, in milliseconds.
 */

/**
 * What the lines can't tell. A session that was closed or stopped writes no last line.
 * @typedef {object} Session
 * @property {number} now
 * @property {boolean} isAlive Whether an agent or the coordinator is at work.
 * @property {boolean} isAsking Whether a question or a permission prompt waits for the human.
 */

/** The only result that leaves nothing for the human to do. */
const DONE = "merged";
/** What the human has to do, by the result of the delivery. */
const TASKS = new Map([
    ["ready", "Merge left to you"],
    ["partly merged", "Partly merged, the rest waits for your answer"],
    ["waiting", "Waits for your answer"],
]);

/** Why a human merges, in the words that the stage Land uses, and what they do about it. */
const MERGE_REASONS = new Map([
    ["deploys", "Merging this deploys or releases, so it's left to you."],
    ["project rule", "This project's CLAUDE.md leaves merging to you."],
    ["needs approval", "GitHub needs a person's approval before this can be merged."],
]);
const NEEDS_APPROVAL = "needs approval";

const MINUTE_MS = 60_000;
/** Between the end of one agent and the start of the next, nobody seems to be at work for a moment. */
const HANDOVER_MS = 15_000;
const MINUTES_PER_HOUR = 60;
const UTC_OFFSET = /([+-])(\d\d):(\d\d)$/;
/** Where the time of day stands in an ISO time, such as `19:04`. */
const CLOCK_RANGE = /** @type {const} */ ([11, 16]);
/** How far the times on the axis of a run may be apart, in minutes. */
const TICK_STEPS = [5, 10, 15, 30, 60, 120, 240, 480, 1440];
const MAX_TICKS = 6;

/**
 * @param {string} text
 * @returns {LogLine[]}
 */
export function readLines(text) {
    return text.split("\n").flatMap((line) => {
        try {
            return [JSON.parse(line)];
        } catch {
            // The last line may be half written.
            return [];
        }
    });
}

/**
 * @param {LogLine[]} lines
 * @param {Stage[]} stages
 * @param {string} repositoryUrl Such as `https://github.com/owner/repo`.
 * @returns {RunProgress}
 */
export function followRun(lines, stages, repositoryUrl) {
    /** @type {RunProgress} */
    const run = {
        repository: new URL(repositoryUrl).pathname.slice(1),
        issues: [],
        isEnded: false,
        since: 0,
        visits: {},
        start: 0,
        lastEvent: 0,
        outerRounds: [],
        utcOffset: 0,
    };
    const innerStages = new Set(stages.filter(({ isInner }) => isInner).map(({ id }) => id));
    /** @type {Map<number, string | undefined>} The results as the notes had them before. */
    const noted = new Map();
    for (const line of lines) {
        const time = Date.parse(line.time);
        run.start ||= time;
        run.lastEvent = time;
        run.utcOffset = readUtcOffset(line.time);
        if (line.event === "queue") {
            readQueue(run, line, noted, time);
        } else if (line.issue === undefined) {
            Object.assign(run, { stage: line.stage, since: time, isEnded: false });
            endVisits(run, time);
            if (line.stage) {
                visit(run, line.stage, time);
                startOuterRound(run, line.stage, time);
            }
        } else if (line.stage) {
            const issue = findOrAdd(run, line.issue, repositoryUrl);
            if (line.event === "start") run.isEnded = false;
            if (line.stage === DELIVERY) followDelivery(run, issue, line, time, innerStages);
            else followStage(issue, line, line.stage, time, innerStages);
            if (!innerStages.has(line.stage)) followOuterRound(run, line, line.stage, time);
            if (line.pr) issue.pr = line.pr;
        }
    }
    return run;
}

/**
 * Clarify looks at the issues side by side, so all of them together are one round.
 * @param {RunProgress} run
 * @param {LogLine} line
 * @param {string} stage
 * @param {number} time
 */
function followOuterRound(run, { event }, stage, time) {
    if (stage === DELIVERY) {
        if (event === "start") endOuterRound(run, time);
    } else if (event === "start") {
        startOuterRound(run, stage, time);
    } else if (run.outerRound?.stage === stage) {
        run.outerRound.end = time;
    }
}

/**
 * @param {RunProgress} run
 * @param {string} stage
 * @param {number} time
 */
function startOuterRound(run, stage, time) {
    if (run.outerRound?.stage === stage) {
        run.outerRound.end = undefined;
        return;
    }
    endOuterRound(run, time);
    const round = run.outerRounds.filter((other) => other.stage === stage).length + 1;
    run.outerRound = { stage, round, start: time };
    run.outerRounds.push(run.outerRound);
}

/**
 * @param {RunProgress} run
 * @param {number} time
 */
function endOuterRound(run, time) {
    if (run.outerRound) run.outerRound.end ??= time;
    run.outerRound = undefined;
}

/**
 * @param {RunProgress} run
 * @param {LogLine} line
 * @param {Map<number, string | undefined>} noted
 * @param {number} time
 */
function readQueue(run, { isEnded = false, issues = [] }, noted, time) {
    const isNewRun = run.isEnded && !isEnded;
    if (isNewRun) {
        const empty = { issues: [], visits: {}, outerRounds: [], outerRound: undefined };
        Object.assign(run, { ...empty, start: time });
        noted.clear();
    }
    const queued = issues.map(({ number, title, url, result }) => {
        const issue = run.issues.find((other) => other.number === number) ?? newIssue(number, url);
        Object.assign(issue, { title, url });
        // The notes lag behind what the hooks saw, so only a result that is new in them counts.
        if (result && result !== noted.get(number)) finish(issue, result, time);
        noted.set(number, result);
        return issue;
    });
    // The coordinator may take an issue out of the queue, but not one that was worked on.
    const others = run.issues.filter((issue) => !queued.includes(issue) && issue.visits[DELIVERY]);
    run.issues = [...others, ...queued];
    run.isEnded = isEnded;
    if (!isEnded) return;
    run.stage = undefined;
    endVisits(run, time);
    endOuterRound(run, time);
}

/**
 * @param {RunProgress} run
 * @param {IssueProgress} issue
 * @param {LogLine} line
 * @param {number} time
 * @param {Set<string>} innerStages
 */
function followDelivery(run, issue, { event, result, reason, agent }, time, innerStages) {
    if (event === "end") {
        // An orchestrator that waits for checks also ends, but has no result yet.
        if (result) finish(issue, result, time);
        if (result) issue.reason = reason;
        return;
    }
    // One issue at a time, so an earlier one that has no result yet has none to come.
    for (const other of run.issues) {
        if (other !== issue && other.visits[DELIVERY] && other.status === "running") {
            other.status = "stopped";
        }
    }
    Object.assign(run, { stage: undefined, visits: {} });
    if (!agent) startOver(issue, innerStages, time);
    Object.assign(issue, { status: "running", result: undefined });
    visit(issue, DELIVERY, time);
}

/**
 * A new orchestrator begins with the first stage again. Clarify came before it, and still counts.
 * @param {IssueProgress} issue
 * @param {Set<string>} innerStages
 * @param {number} time
 */
function startOver(issue, innerStages, time) {
    const visits = Object.fromEntries(
        Object.entries(issue.visits).filter(([id]) => id !== DELIVERY && !innerStages.has(id)),
    );
    const history = issue.history.filter(({ stage }) => !innerStages.has(stage));
    Object.assign(issue, { visits, history, stage: undefined, since: time });
}

/**
 * @param {IssueProgress} issue
 * @param {LogLine} line
 * @param {string} stage
 * @param {number} time
 * @param {Set<string>} innerStages
 */
function followStage(issue, { event, result }, stage, time, innerStages) {
    const current = issue.visits[stage];
    if (event === "end") {
        if (!current) return;
        // A worker can report twice about the same end, and only one of the two has the result.
        current.result = result ?? (current.isRunning ? undefined : current.result);
        current.latest.result = current.result;
        if (current.isRunning && issue.stage === stage) issue.since = time;
        endVisit(current, time);
        if (!innerStages.has(stage) && issue.status === "running") issue.status = "queued";
        return;
    }
    if (issue.stage === stage && current?.isRunning) return;
    const isNewRound = issue.stage !== stage;
    // No event tells that a skill has ended, so it ends when the next stage starts.
    for (const other of Object.keys(issue.visits)) {
        const before = issue.visits[other];
        if (before && other !== DELIVERY) endVisit(before, time);
    }
    issue.history.push(visit(issue, stage, time, isNewRound));
    Object.assign(issue, { stage, since: time, status: "running", result: undefined });
}

/**
 * @param {Pick<IssueProgress, "visits">} owner An issue, or the run.
 * @param {string} stage
 * @param {number} time
 * @param {boolean} [isNewRound]
 * @returns {Round}
 */
function visit(owner, stage, time, isNewRound = true) {
    const before = owner.visits[stage];
    if (before) endVisit(before, time);
    const rounds = (before?.rounds ?? 0) + (isNewRound ? 1 : 0);
    const latest = { stage, round: rounds, start: time };
    const spent = before?.spent ?? 0;
    owner.visits[stage] = { rounds, since: time, spent, isRunning: true, latest };
    return latest;
}

/**
 * @param {Visit} visited
 * @param {number} time
 */
function endVisit(visited, time) {
    if (visited.isRunning) {
        visited.spent += time - visited.since;
        visited.latest.end = time;
    }
    visited.isRunning = false;
}

/**
 * @param {Pick<IssueProgress, "visits">} owner
 * @param {number} time
 */
function endVisits({ visits }, time) {
    for (const visited of Object.values(visits)) endVisit(visited, time);
}

/**
 * @param {IssueProgress} issue
 * @param {string} result
 * @param {number} time
 */
function finish(issue, result, time) {
    endVisits(issue, time);
    const status = result === DONE ? "finished" : "waiting";
    Object.assign(issue, { status, result, since: time });
}

/**
 * @param {RunProgress} run
 * @param {number} number
 * @param {string} repositoryUrl
 */
function findOrAdd(run, number, repositoryUrl) {
    const known = run.issues.find((issue) => issue.number === number);
    if (known) return known;
    // GitHub leads this address on to the pull request, if the number is one.
    const issue = newIssue(number, `${repositoryUrl}/issues/${number}`);
    run.issues.push(issue);
    return issue;
}

/**
 * @param {number} number
 * @param {string} url
 * @returns {IssueProgress}
 */
function newIssue(number, url) {
    return { number, title: "", url, status: "queued", since: 0, visits: {}, history: [] };
}

/**
 * Whether somebody works on the run. While an orchestrator has an issue, only its agents count: after
 * an interruption, the human may use the same session for something else.
 * @param {RunProgress} run
 * @param {{ now: number, hasWorker: boolean, isIdle: boolean }} session
 */
export function isAtWork(run, { now, hasWorker, isIdle }) {
    if (hasWorker || now - run.lastEvent < HANDOVER_MS) return true;
    return !isIdle && !run.issues.some(({ status }) => status === "running");
}

/**
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {View}
 */
export function createView(run, stages, session) {
    const end = endOf(run, session);
    return {
        row: describeRun(run, stages, session),
        isGoingOn: session.isAlive && !run.isEnded,
        isEnded: run.isEnded,
        repository: run.repository,
        start: run.start,
        end,
        ticks: listTicks(run, end),
        outerRounds: run.outerRounds.map((round) => describeRoundOf(round, run, stages, end)),
        summary: summarize(run, session),
        outerStage: describeOuterStage(run, stages, session),
        graph: isBetweenIssues(run) ? describeRunGraph(run, stages, session) : undefined,
        issues: run.issues.map((issue) => {
            const { number, title, url, pr } = issue;
            const status = statusOf(issue, session);
            const steps = listSteps(issue, stages, session);
            const rounds = listRounds(issue, run, stages, end);
            const text = describeIssue(issue, stages, session);
            const graph = issue.visits[DELIVERY] && describeGraph(run, issue, stages, session);
            const task = describeTask(issue);
            return { number, title, url, pr, status, steps, rounds, graph, task, ...text };
        }),
    };
}

/**
 * Until when the run is known. It moves on once a minute, because every change draws the panel again.
 * @param {RunProgress} run
 * @param {Session} session
 */
function endOf(run, { now, isAlive }) {
    if (!isAlive || run.isEnded) return run.lastEvent;
    const minutes = Math.floor((now - run.start) / MINUTE_MS);
    return Math.max(run.lastEvent, run.start + minutes * MINUTE_MS);
}

/**
 * @param {IssueProgress} issue
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {number} end
 * @returns {RoundView[]} Without Clarify, which the queue tells about.
 */
function listRounds(issue, run, stages, end) {
    return issue.history
        .filter(({ stage }) => stages.find(({ id }) => id === stage)?.isInner)
        .map((round) => {
            const result = round.result ?? inferResult(issue, round, stages);
            return describeRoundOf({ ...round, result }, run, stages, end);
        });
}

/**
 * A skill doesn't report to the hook. If the delivery ended in its stage, it ended the same way.
 * @param {IssueProgress} issue
 * @param {Round | undefined} round
 * @param {Stage[]} stages
 */
function inferResult({ result, history }, round, stages) {
    if (!round || !result || round !== history.at(-1)) return undefined;
    const words = stages.find(({ id }) => id === round.stage)?.results;
    return words?.includes(result) ? result : undefined;
}

/**
 * @param {Round} round
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {number} runEnd
 * @returns {RoundView}
 */
function describeRoundOf({ stage, round, start, end, result }, { utcOffset }, stages, runEnd) {
    const { name = stage, color } = stages.find(({ id }) => id === stage) ?? {};
    const last = end ?? Math.max(start, runEnd);
    return {
        stage,
        name: round > 1 ? `${name}, round ${round}` : name,
        color,
        round,
        start,
        end: last,
        from: formatClock(start, utcOffset),
        to: end === undefined ? undefined : formatClock(end, utcOffset),
        time: formatDuration(last - start),
        result,
    };
}

/**
 * Round times of day, as few as the axis has room for.
 * @param {RunProgress} run
 * @param {number} end
 */
function listTicks({ start, utcOffset }, end) {
    const minutes = (end - start) / MINUTE_MS;
    const step = TICK_STEPS.find((one) => minutes / one <= MAX_TICKS) ?? TICK_STEPS.at(-1) ?? 1;
    const stepMs = step * MINUTE_MS;
    const first = Math.ceil((start + utcOffset) / stepMs) * stepMs - utcOffset;
    const count = Math.max(0, Math.floor((end - first) / stepMs) + 1);
    return Array.from({ length: count }, (_, index) => {
        const time = first + index * stepMs;
        return { time, label: formatClock(time, utcOffset) };
    });
}

/** @param {string} time Such as `2026-12-27T19:09:05+01:00`. */
function readUtcOffset(time) {
    const [, sign, hours, minutes] = UTC_OFFSET.exec(time) ?? [];
    const offset = (Number(hours ?? 0) * MINUTES_PER_HOUR + Number(minutes ?? 0)) * MINUTE_MS;
    return sign === "-" ? -offset : offset;
}

/**
 * @param {number} time
 * @param {number} utcOffset
 */
function formatClock(time, utcOffset) {
    return new Date(time + utcOffset).toISOString().slice(...CLOCK_RANGE);
}

/**
 * @param {IssueProgress} issue
 * @returns {Task | undefined}
 */
function describeTask({ status, result, reason, url, pr }) {
    if (status === "stopped") {
        const text = "The run went on without a result for this issue.";
        return { text, action: "Look at the issue ↗", url, isToContinue: true };
    }
    if (status !== "waiting") return undefined;
    if (result === "ready") {
        return {
            text: MERGE_REASONS.get(reason ?? "") ?? "Only the merge is missing. It's left to you.",
            action: reason === NEEDS_APPROVAL ? "Approve on GitHub ↗" : "Merge on GitHub ↗",
            url: pr ?? url,
            isToContinue: false,
        };
    }
    const text = "What it needs from you is in a comment on the issue. Answer there, then go on.";
    return { text, action: "Answer on GitHub ↗", url, isToContinue: true };
}

/**
 * @param {IssueProgress} issue
 * @param {Session} session
 * @returns {IssueStatus}
 */
function statusOf({ status }, { isAlive }) {
    return status === "running" && !isAlive ? "paused" : status;
}

/**
 * @param {RunProgress} run
 * @param {Session} session
 * @returns {Summary}
 */
function summarize(run, session) {
    const [done, waiting, total] = [
        countIssues(run, "finished"),
        countIssues(run, "waiting"),
        run.issues.length,
    ];
    const isGoingOn = session.isAlive && !run.isEnded;
    return {
        alert: run.isEnded ? undefined : describeHold(session),
        progress: `${done} of ${total} done`,
        request: describeWaiting(waiting),
        time: formatDuration((isGoingOn ? session.now : run.lastEvent) - run.start),
        done,
        waiting,
        total,
    };
}

/**
 * @param {RunProgress} run
 * @param {IssueStatus} status
 */
function countIssues({ issues }, status) {
    return issues.filter((issue) => issue.status === status).length;
}

/** @param {number} count */
function describeWaiting(count) {
    return count > 0 ? `${count} ${count === 1 ? "needs" : "need"} you` : undefined;
}

/** @param {Session} session */
function describeHold({ isAlive, isAsking }) {
    if (!isAlive) return "Paused";
    return isAsking ? "Waiting for your answer" : undefined;
}

/**
 * The stages of an issue in the order of the blueprint, once an orchestrator has it.
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {Step[]}
 */
function listSteps(issue, stages, session) {
    if (!issue.visits[DELIVERY]) return [];
    const steps = stages.filter(({ isInner, kind }) => isInner && kind === "work");
    const last = steps.findLastIndex(({ id }) => issue.visits[id]);
    const status = statusOf(issue, session);
    return steps.map((stage, index) => {
        const visited = issue.visits[stage.id];
        if (visited) {
            const step = describeVisit(stage, visited, status === "running", session);
            return { ...step, result: step.result ?? inferResult(issue, visited.latest, stages) };
        }
        // An issue that waits for the human can still go on with the stages after the last one.
        return unvisited(stage, status === "finished" || index < last);
    });
}

/**
 * @param {Stage} stage
 * @param {Visit} visited
 * @param {boolean} isActive Whether somebody is at work on what the stage belongs to.
 * @param {Session} session
 * @returns {Step}
 */
function describeVisit({ id, name, color }, visited, isActive, session) {
    const { rounds, result, isRunning } = visited;
    const time = describeTimeSpent(visited, isActive ? session.now : undefined);
    const state = isRunning ? stateOfOngoing(isActive, session) : "finished";
    return { id, name, color, state, time, rounds, result };
}

/**
 * @param {boolean} isActive
 * @param {Session} session
 * @returns {Step["state"]}
 */
function stateOfOngoing(isActive, { isAsking }) {
    if (!isActive) return "paused";
    return isAsking ? "waiting" : "running";
}

/**
 * @param {Stage} stage
 * @param {boolean} isSkipped Whether the run can't come to it anymore.
 * @returns {Step}
 */
function unvisited({ id, name, color }, isSkipped) {
    return { id, name, color, state: isSkipped ? "skipped" : "ahead", rounds: 0 };
}

/**
 * Whether no orchestrator is at work, although the run goes on: before the first issue, after the last
 * one, and while a stage looks at several issues at once.
 * @param {RunProgress} run
 */
function isBetweenIssues({ issues, isEnded, stage }) {
    if (isEnded || issues.length === 0) return false;
    return (
        Boolean(stage) ||
        !issues.some(({ status, visits }) => status === "running" && visits[DELIVERY])
    );
}

/**
 * The graph of the run, whose stages inside Delivery have no state, as each issue has its own.
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {Graph}
 */
function describeRunGraph(run, stages, session) {
    const steps = listOuterSteps(run, run.issues, stages, session);
    const last = steps.findLast(({ state }) => state === "finished");
    // The human gets the questions of Clarify after its last worker has ended.
    if (session.isAsking && last && !steps.some(isCurrent)) last.state = "waiting";
    return { steps, taken: countTransitions(reached(steps)) };
}

/**
 * @param {RunProgress} run
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {Graph}
 */
function describeGraph(run, issue, stages, session) {
    const outer = listOuterSteps(run, [issue], stages, session);
    const inner = [
        ...listInner(stages, "start").map((stage) => describeFirst(stage, issue, session)),
        ...listSteps(issue, stages, session),
        ...listInner(stages, "end").map((stage) => describeLast(stage, issue)),
    ];
    const path = [
        ...listInner(stages, "start").map(({ id }) => id),
        ...listPath(issue, stages),
        ...(issue.result === undefined ? [] : listInner(stages, "end").map(({ id }) => id)),
    ];
    return {
        steps: [...outer, ...inner],
        taken: { ...countTransitions(reached(outer)), ...countTransitions(path) },
    };
}

/**
 * The stages inside Delivery that the issue went through. A worker that goes on has not left its stage.
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 */
function listPath({ history }, stages) {
    const inner = new Set(stages.filter(({ isInner }) => isInner).map(({ id }) => id));
    return history
        .map(({ stage }) => stage)
        .filter((stage) => inner.has(stage))
        .filter((stage, index, all) => stage !== all[index - 1]);
}

/**
 * @param {Stage[]} stages
 * @param {string} kind
 */
function listInner(stages, kind) {
    return stages.filter((stage) => stage.isInner && stage.kind === kind);
}

/**
 * The orchestrator itself is at work in the first stage, until it starts a worker.
 * @param {Stage} stage
 * @param {IssueProgress} issue
 * @param {Session} session
 * @returns {Step}
 */
function describeFirst({ id, name }, issue, session) {
    const isLeft = issue.stage !== undefined || issue.result !== undefined;
    const state = isLeft ? "finished" : stateOfDelivery(statusOf(issue, session), session);
    return { id, name, state, rounds: 0 };
}

/**
 * @param {Stage} stage
 * @param {IssueProgress} issue
 * @returns {Step}
 */
function describeLast({ id, name }, { status }) {
    const state = status === "finished" || status === "waiting" ? status : "ahead";
    return { id, name, state, rounds: 0 };
}

/**
 * @param {IssueStatus} status
 * @param {Session} session
 * @returns {Step["state"]}
 */
function stateOfDelivery(status, session) {
    if (status === "running") return stateOfOngoing(true, session);
    if (status === "stopped") return "paused";
    return status === "queued" ? "ahead" : status;
}

/**
 * The stages around the issues, and Delivery as one of them.
 * @param {RunProgress} run
 * @param {IssueProgress[]} issues The ones that the graph is about.
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {Step[]}
 */
function listOuterSteps(run, issues, stages, session) {
    const outer = stages.filter(({ isInner }) => !isInner);
    const visits = outer.map(({ id }) => longestVisit([...issues, run], id));
    const last = visits.findLastIndex(Boolean);
    return outer.map((stage, index) => {
        const { id, name, kind } = stage;
        const visited = visits[index];
        if (kind === "start") return { id, name, state: "finished", rounds: 0 };
        if (kind === "end")
            return { id, name, state: run.isEnded ? "finished" : "ahead", rounds: 0 };
        if (!visited) return unvisited(stage, run.isEnded || index < last);
        if (id === DELIVERY) return describeDelivery(stage, issues, visited, session);
        const step = describeVisit(stage, visited, session.isAlive, session);
        // Each of several issues has a result of its own.
        return issues.length === 1 ? step : { ...step, result: undefined };
    });
}

/**
 * @param {Stage} stage
 * @param {IssueProgress[]} issues
 * @param {Visit} visited
 * @param {Session} session
 * @returns {Step}
 */
function describeDelivery({ id, name }, issues, visited, session) {
    const [issue, ...others] = issues;
    // Several issues are in several states, and none of them is at work.
    if (!issue || others.length > 0) return { id, name, state: "finished", rounds: 0 };
    const status = statusOf(issue, session);
    const time = describeTimeSpent(visited, status === "running" ? session.now : undefined);
    return {
        id,
        name,
        state: stateOfDelivery(status, session),
        time,
        rounds: 0,
        result: issue.result,
    };
}

/**
 * Several workers clarify at the same time, so their times don't add up.
 * @param {Pick<IssueProgress, "visits">[]} owners
 * @param {string} stage
 * @returns {Visit | undefined}
 */
function longestVisit(owners, stage) {
    const visits = owners.flatMap(({ visits: all }) => all[stage] ?? []);
    const running = visits.filter(({ isRunning }) => isRunning);
    if (running.length > 0) return running.toSorted((a, b) => a.since - b.since)[0];
    return visits.toSorted((a, b) => b.spent - a.spent)[0];
}

/** @param {Step} step */
function isCurrent({ state }) {
    return state === "running" || state === "paused" || state === "waiting";
}

/**
 * The ids of the stages that the run came to.
 * @param {Step[]} steps
 */
function reached(steps) {
    return steps
        .filter(({ state }) => state !== "ahead" && state !== "skipped")
        .map(({ id }) => id);
}

/**
 * @param {string[]} path The ids of stages.
 * @returns {Record<string, number>} By the id of the transition from one to the next.
 */
function countTransitions(path) {
    /** @type {Record<string, number>} */
    const taken = {};
    for (const [index, to] of path.entries()) {
        const from = path[index - 1];
        if (from === undefined) continue;
        const id = `${from}->${to}`;
        taken[id] = (taken[id] ?? 0) + 1;
    }
    return taken;
}

/**
 * @param {Visit} visited
 * @param {number} [now] Missing if nobody knows how long a round went on before it was interrupted.
 */
function describeTimeSpent({ spent, since, isRunning }, now) {
    if (!isRunning) return formatDuration(spent);
    return now === undefined ? undefined : formatDuration(spent + now - since);
}

/**
 * Where an issue is, such as `Review, round 2 of 3, 14 min`.
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 * @param {number} now
 * @returns {string}
 */
export function describeStage(issue, stages, now) {
    const stage = stages.find(({ id }) => id === issue.stage);
    const visited = stage && issue.visits[stage.id];
    const time = formatDuration(now - issue.since);
    if (!stage || !visited) return `Start, ${time}`;
    const round =
        visited.rounds > 1 ? `, ${describeRound(visited.rounds, stage).toLowerCase()}` : "";
    if (visited.isRunning) return `${stage.name}${round}, ${time}`;
    return `${stage.name}${round} finished${visited.result ? `: ${visited.result}` : ""}, ${time} ago`;
}

/**
 * @param {number} rounds
 * @param {Stage} stage
 */
function describeRound(rounds, { maxRounds }) {
    // Another stage can also lead back here, and those rounds have a limit of their own.
    return maxRounds && rounds <= maxRounds ? `Round ${rounds} of ${maxRounds}` : `Round ${rounds}`;
}

/** @param {number} milliseconds */
export function formatDuration(milliseconds) {
    const minutes = Math.floor(milliseconds / MINUTE_MS);
    if (minutes < 1) return "<1 min";
    if (minutes < MINUTES_PER_HOUR) return `${minutes} min`;
    return `${Math.floor(minutes / MINUTES_PER_HOUR)} h ${minutes % MINUTES_PER_HOUR} min`;
}

/**
 * The row above the message box, or undefined if nothing goes on and nothing waits for the human.
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {string | undefined}
 */
export function describeRun(run, stages, session) {
    const waiting = describeWaiting(countIssues(run, "waiting"));
    if (run.isEnded || run.issues.length === 0) return waiting;

    const queued = countIssues(run, "queued");
    const current = describeCurrent(run, stages, session);
    if (queued === 0 && !current) return waiting;
    return [describeHold(session), current, queued > 0 && `${queued} queued`, waiting]
        .filter(Boolean)
        .join(" · ");
}

/**
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {Session} session
 */
function describeOuterStage(run, stages, { now, isAlive }) {
    const stage = stages.find(({ id }) => id === run.stage);
    if (!stage) return undefined;
    return isAlive ? `${stage.name}, ${formatDuration(now - run.since)}` : stage.name;
}

/**
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {Session} session
 */
function describeCurrent(run, stages, session) {
    const outer = describeOuterStage(run, stages, session);
    if (outer) return outer;
    const running = run.issues.filter(({ status }) => status === "running");
    const [first] = running;
    if (!first) return undefined;
    const name = nameOf(first.stage, stages);
    if (running.length > 1) return `${name}, ${running.length} issues`;
    return `#${first.number} ${session.isAlive ? describeStage(first, stages, session.now) : name}`;
}

/**
 * What the panel says about an issue.
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {Pick<IssueView, "headline" | "detail" | "time">}
 */
function describeIssue(issue, stages, session) {
    const delivery = issue.visits[DELIVERY];
    const time = delivery && describeTimeSpent(delivery);
    const name = nameOf(issue.stage, stages);
    switch (issue.status) {
        case "queued":
            return { headline: "Queued", detail: describeClarified(issue, stages) };
        case "finished":
            return { headline: "Merged", time };
        case "waiting":
            return { headline: TASKS.get(issue.result ?? "") ?? "Waits for you", time };
        case "stopped":
            return { headline: `Stopped at ${name}` };
        default:
            return { headline: name, ...describeCurrentStage(issue, stages, session) };
    }
}

/**
 * What Clarify found out about an issue that waits for its turn.
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 */
function describeClarified({ history }, stages) {
    const outer = history.findLast(({ stage }) => !stages.find(({ id }) => id === stage)?.isInner);
    return outer?.result && `Clarified: ${outer.result}`;
}

/**
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {Pick<IssueView, "detail" | "time">}
 */
function describeCurrentStage(issue, stages, { now, isAlive }) {
    const stage = stages.find(({ id }) => id === issue.stage);
    const visited = stage && issue.visits[stage.id];
    const round = stage && visited && visited.rounds > 1 && describeRound(visited.rounds, stage);
    const time = formatDuration(now - issue.since);
    const hasEnded = visited && !visited.isRunning;
    const end = hasEnded && `${visited.result ?? "finished"} ${time} ago`;
    const detail = [round, end, !isAlive && "Paused"].filter(Boolean).join(" · ") || undefined;
    return { detail, time: isAlive && !hasEnded ? time : undefined };
}

/**
 * @param {string | undefined} id
 * @param {Stage[]} stages
 */
function nameOf(id, stages) {
    return stages.find((stage) => stage.id === id)?.name ?? "Start";
}
