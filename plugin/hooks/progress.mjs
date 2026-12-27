// Works out from the lines of the logbook how a run of the factory stands: which issues are queued,
// running, waiting for the human or finished, and which stages each one went through. The mod
// `show-progress` draws it. It touches no files, because a mod has no access to Node.js.

import { DELIVERY } from "./blueprint.mjs";

/** @typedef {import("./blueprint.mjs").Stage} Stage */
/** @typedef {import("../types/index.d.ts").IssueStatus} IssueStatus */
/** @typedef {import("../types/index.d.ts").Step} Step */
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
 * @property {string} [agent]
 * @property {string} [pr]
 * @property {boolean} [isEnded]
 * @property {QueuedIssue[]} [issues]
 */

/**
 * How often a stage of an issue started, and how it ended last.
 * @typedef {{ rounds: number, since: number, isRunning: boolean, result?: string }} Visit
 */

/**
 * @typedef {object} IssueProgress
 * @property {number} number
 * @property {string} title Empty if the notes don't name it.
 * @property {string} url
 * @property {string} [pr]
 * @property {IssueStatus} status
 * @property {string} [result]
 * @property {string} [stage] The id of the stage it is at, or was at last.
 * @property {number} since When that stage started or ended, in milliseconds.
 * @property {Record<string, Visit>} visits By the id of the stage.
 */

/**
 * @typedef {object} RunProgress
 * @property {IssueProgress[]} issues
 * @property {boolean} isEnded
 * @property {string} [stage] The id of an outer stage that looks at several issues at once.
 * @property {number} since When `stage` started, in milliseconds.
 * @property {number} lastEvent In milliseconds.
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
/** The result that says nothing more than its status does. */
const WAITING = "waiting";

const MINUTE_MS = 60_000;
/** Between the end of one agent and the start of the next, nobody seems to be at work for a moment. */
const HANDOVER_MS = 15_000;
const MINUTES_PER_HOUR = 60;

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
    const run = { issues: [], isEnded: false, since: 0, lastEvent: 0 };
    const innerStages = new Set(stages.filter(({ isInner }) => isInner).map(({ id }) => id));
    /** @type {Map<number, string | undefined>} The results as the notes had them before. */
    const noted = new Map();
    for (const line of lines) {
        const time = Date.parse(line.time);
        run.lastEvent = time;
        if (line.event === "queue") {
            readQueue(run, line, noted, time);
        } else if (line.issue === undefined) {
            Object.assign(run, { stage: line.stage, since: time, isEnded: false });
        } else if (line.stage) {
            const issue = findOrAdd(run, line.issue, repositoryUrl);
            if (line.event === "start") run.isEnded = false;
            if (line.stage === DELIVERY) followDelivery(run, issue, line, time);
            else followStage(issue, line, line.stage, time, innerStages);
            if (line.pr) issue.pr = line.pr;
        }
    }
    return run;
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
        run.issues = [];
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
    if (isEnded) run.stage = undefined;
}

/**
 * @param {RunProgress} run
 * @param {IssueProgress} issue
 * @param {LogLine} line
 * @param {number} time
 */
function followDelivery(run, issue, { event, result, agent }, time) {
    if (event === "end") {
        // An orchestrator that waits for checks also ends, but has no result yet.
        if (result) finish(issue, result, time);
        return;
    }
    // One issue at a time, so an earlier one that has no result yet has none to come.
    for (const other of run.issues) {
        if (other !== issue && other.visits[DELIVERY] && other.status === "running") {
            other.status = "stopped";
        }
    }
    run.stage = undefined;
    if (!agent) Object.assign(issue, { visits: {}, stage: undefined, since: time });
    Object.assign(issue, { status: "running", result: undefined });
    visit(issue, DELIVERY, time);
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
        if (current.isRunning && issue.stage === stage) issue.since = time;
        current.isRunning = false;
        if (!innerStages.has(stage) && issue.status === "running") issue.status = "queued";
        return;
    }
    if (issue.stage === stage && current?.isRunning) return;
    const isNewRound = issue.stage !== stage;
    // No event tells that a skill has ended, so it ends when the next stage starts.
    for (const other of Object.keys(issue.visits)) {
        const before = issue.visits[other];
        if (before && other !== DELIVERY) before.isRunning = false;
    }
    visit(issue, stage, time, isNewRound);
    Object.assign(issue, { stage, since: time, status: "running", result: undefined });
}

/**
 * @param {IssueProgress} issue
 * @param {string} stage
 * @param {number} time
 * @param {boolean} [isNewRound]
 */
function visit(issue, stage, time, isNewRound = true) {
    const rounds = (issue.visits[stage]?.rounds ?? 0) + (isNewRound ? 1 : 0);
    issue.visits[stage] = { rounds, since: time, isRunning: true };
}

/**
 * @param {IssueProgress} issue
 * @param {string} result
 * @param {number} time
 */
function finish(issue, result, time) {
    for (const visited of Object.values(issue.visits)) visited.isRunning = false;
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
    return { number, title: "", url, status: "queued", since: 0, visits: {} };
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
    return {
        row: describeRun(run, stages, session),
        isGoingOn: session.isAlive && !run.isEnded,
        issues: run.issues.map((issue) => {
            const { number, title, url, pr, status } = issue;
            const text = describeIssue(issue, stages, session);
            return { number, title, url, pr, status, text, steps: listSteps(issue, stages) };
        }),
    };
}

/**
 * The stages of an issue in the order of the blueprint, once an orchestrator has it.
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 * @returns {Step[]}
 */
export function listSteps(issue, stages) {
    if (!issue.visits[DELIVERY]) return [];
    const steps = stages.filter(({ isInner, kind }) => isInner && kind === "work");
    const last = steps.findLastIndex(({ id }) => issue.visits[id]);
    const hasEnded = issue.status === "finished" || issue.status === "waiting";
    return steps.map(({ id, name }, index) => {
        const visited = issue.visits[id];
        if (visited) return { name, state: visited.isRunning ? "running" : "finished" };
        return { name, state: hasEnded || index < last ? "skipped" : "ahead" };
    });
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
    const round = visited.rounds > 1 ? `, ${describeRound(visited.rounds, stage)}` : "";
    if (visited.isRunning) return `${stage.name}${round}, ${time}`;
    return `${stage.name}${round} finished${visited.result ? `: ${visited.result}` : ""}, ${time} ago`;
}

/**
 * @param {number} rounds
 * @param {Stage} stage
 */
function describeRound(rounds, { maxRounds }) {
    // Another stage can also lead back here, and those rounds have a limit of their own.
    return maxRounds && rounds <= maxRounds ? `round ${rounds} of ${maxRounds}` : `round ${rounds}`;
}

/** @param {number} milliseconds */
export function formatDuration(milliseconds) {
    const minutes = Math.floor(milliseconds / MINUTE_MS);
    if (minutes < 1) return "less than 1 min";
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
export function describeRun(run, stages, { now, isAlive, isAsking }) {
    const count = (/** @type {IssueStatus} */ status) =>
        run.issues.filter((issue) => issue.status === status).length;
    const waiting = count("waiting") > 0 ? [`${count("waiting")} waiting for you`] : [];
    if (run.isEnded || run.issues.length === 0) return waiting[0];

    const current = describeCurrent(run, stages, now, isAlive);
    const hasWorkLeft = count("queued") > 0 || current !== undefined;
    if (!hasWorkLeft) return waiting[0];
    const lead = isAlive ? (isAsking ? ["Waiting for your answer"] : []) : ["Paused"];
    const queued = count("queued") > 0 ? [`${count("queued")} queued`] : [];
    return [...lead, ...(current ? [current] : []), ...queued, ...waiting].join(" · ");
}

/**
 * @param {RunProgress} run
 * @param {Stage[]} stages
 * @param {number} now
 * @param {boolean} isAlive
 */
function describeCurrent(run, stages, now, isAlive) {
    const outer = stages.find(({ id }) => id === run.stage);
    if (outer) return isAlive ? `${outer.name}, ${formatDuration(now - run.since)}` : outer.name;
    const running = run.issues.filter(({ status }) => status === "running");
    const [first] = running;
    if (!first) return undefined;
    if (running.length > 1) return `${nameOf(first.stage, stages)}, ${running.length} issues`;
    const where = isAlive ? describeStage(first, stages, now) : nameOf(first.stage, stages);
    return `#${first.number} ${where}`;
}

/**
 * What the panel says about an issue.
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 * @param {Session} session
 * @returns {string}
 */
export function describeIssue(issue, stages, { now, isAlive }) {
    const isRunning = issue.status === "running";
    if (isRunning && isAlive) return `Running: ${describeStage(issue, stages, now)}`;
    if (isRunning || issue.status === "stopped") {
        return `Stopped at ${nameOf(issue.stage, stages)}`;
    }
    if (issue.status === "queued") return "Queued";
    if (issue.status === "finished") return `Finished: ${issue.result}`;
    return issue.result === WAITING ? "Waiting for you" : `Waiting for you: ${issue.result}`;
}

/**
 * @param {string | undefined} id
 * @param {Stage[]} stages
 */
function nameOf(id, stages) {
    return stages.find((stage) => stage.id === id)?.name ?? "Start";
}
