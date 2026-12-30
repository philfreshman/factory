// Works out from the lines of the logbook how a run of the factory stands: which issues are queued,
// running, waiting for the human or finished, and which stages each one went through. The mod
// `show-progress` draws it. It touches no files, because a mod has no access to Node.js.

import { DELIVERY } from "./blueprint.mjs";

/** @typedef {import("./blueprint.mjs").Stage} Stage */
/** @typedef {import("../types/index.d.ts").IssueStatus} IssueStatus */
/** @typedef {import("../types/index.d.ts").Step} Step */
/** @typedef {import("../types/index.d.ts").Summary} Summary */
/** @typedef {import("../types/index.d.ts").IssueView} IssueView */
/** @typedef {import("../types/index.d.ts").RoundView} RoundView */
/** @typedef {import("../types/index.d.ts").SliceView} SliceView */
/** @typedef {import("../types/index.d.ts").Task} Task */
/** @typedef {import("../types/index.d.ts").View} View */
/** @typedef {{ number: number, title: string, url: string, result?: string }} QueuedIssue */
/** @typedef {{ title: string, isMerged: boolean, pr?: string }} Slice One of the small pull requests that a big issue is cut into. */

/**
 * One line of the logbook. A `queue` line holds the notes of the coordinator. A `start` with an `agent`
 * continues that worker instead of starting a new one. A `push` and a `pull-request` have no stage: they
 * belong to the one that runs. A `usage` is one turn of the stage's worker, which can have several. The
 * panel doesn't show it.
 * @typedef {object} LogLine
 * @property {string} time
 * @property {"start" | "end" | "queue" | "push" | "pull-request" | "usage"} event
 * @property {number} [issue]
 * @property {string} [stage]
 * @property {string} [result]
 * @property {string} [reason] Why a human merges.
 * @property {string} [agent]
 * @property {string} [pr]
 * @property {string} [pushedAt] When the push arrived. The line can come later.
 * @property {Slice[]} [slices] What the plan cuts the issue into. Empty if it is one pull request.
 * @property {boolean} [isMoreLeft] Whether more of the issue follows once the human has merged this.
 * @property {boolean} [isEnded]
 * @property {QueuedIssue[]} [issues]
 * @property {string} [notes] The path of the notes, for the hook to find them again.
 * @property {string} [model] The one that answered last in the turn.
 * @property {import("./usage.mjs").Tokens} [tokens]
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
 * @property {boolean} hasCurrentPullRequest Whether `pr` is from this delivery. Land may have merged it already.
 * @property {boolean} isSliceOpen Whether this delivery has not merged its slice yet.
 * @property {boolean} [isMoreLeft] Whether more follows after a merge that is left to the human.
 * @property {number} [pushedAt] The last push in this round of its stage, in milliseconds.
 * @property {Slice[]} slices In the order they are built. Empty if the issue is one pull request.
 * @property {Slice[]} slicesBefore The slices before this delivery merged one, to take that back.
 * @property {Round[]} history What it went through, except for the delivery as a whole.
 */

/**
 * @typedef {object} RunProgress
 * @property {string} repository Such as `owner/repo`.
 * @property {IssueProgress[]} issues
 * @property {boolean} isEnded
 * @property {string} [stage] The id of an outer stage that looks at several issues at once.
 * @property {number} since When `stage` started, in milliseconds.
 * @property {number} start When the run began, in milliseconds.
 * @property {number} lastEvent In milliseconds.
 * @property {number} utcOffset How far the clock of the human is ahead of UTC, in milliseconds.
 */

/**
 * What the lines can't tell. A session that was closed or stopped writes no last line.
 * @typedef {object} Session
 * @property {number} now
 * @property {boolean} isAlive Whether an agent or the coordinator is at work.
 * @property {number} [lastActive] When an agent at work last did something, in milliseconds.
 * @property {boolean} isAsking Whether a question or a permission prompt waits for the human.
 */

/** The only result that leaves nothing for the human to do. */
const DONE = "merged";
/** One slice of a big issue is merged, and the next one starts without the human. */
const NEXT_SLICE = "next slice";
/** The pull request only lacks the merge by a human. */
const READY = "ready";
/** The results after which the pull request of this delivery is merged. */
const MERGED_RESULTS = new Set([DONE, NEXT_SLICE, "partly merged"]);
/** What the human has to do, by the result of the delivery. */
const TASKS = new Map([
    [READY, "Merge left to you"],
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

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;
/** Every change draws the panel again, so the seconds move on in steps. */
const ACTIVITY_STEP_MS = 10_000;
/** Between the end of one agent and the start of the next, nobody seems to be at work for a moment. */
const HANDOVER_MS = 15_000;
const MINUTES_PER_HOUR = 60;
const PULL_REQUEST_NUMBER = /\d+$/;
const UTC_OFFSET = /([+-])(\d\d):(\d\d)$/;
/** Where the time of day stands in an ISO time, such as `19:04`. */
const CLOCK_RANGE = /** @type {const} */ ([11, 16]);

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
        start: 0,
        lastEvent: 0,
        utcOffset: 0,
    };
    const innerStages = new Set(stages.filter(({ isInner }) => isInner).map(({ id }) => id));
    /** @type {Map<number, string | undefined>} The results as the notes had them before. */
    const noted = new Map();
    for (const line of lines) {
        // It can arrive after the end of its stage, and changes nothing about how the run stands.
        if (line.event === "usage") continue;
        const time = Date.parse(line.time);
        run.start ||= time;
        run.lastEvent = time;
        run.utcOffset = readUtcOffset(line.time);
        if (line.event === "queue") {
            readQueue(run, line, noted, time);
        } else if (line.event === "push" || line.event === "pull-request") {
            followWork(run, line);
        } else if (line.issue === undefined) {
            Object.assign(run, { stage: line.stage, since: time, isEnded: false });
        } else if (line.stage) {
            const issue = findOrAdd(run, line.issue, repositoryUrl);
            if (line.event === "start") run.isEnded = false;
            if (line.stage === DELIVERY) followDelivery(run, issue, line, time, innerStages);
            else followStage(issue, line, line.stage, time, innerStages);
            if (line.pr) Object.assign(issue, { pr: line.pr, hasCurrentPullRequest: true });
            if (line.slices) planSlices(issue, line.slices);
            if (line.stage === DELIVERY && line.event === "end") mergeSlices(issue, line.result);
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
        Object.assign(run, { issues: [], start: time });
        noted.clear();
    }
    const queued = issues.map(({ number, title, url, result }) => {
        const issue = run.issues.find((other) => other.number === number) ?? newIssue(number, url);
        Object.assign(issue, { title, url });
        // The notes lag behind what the hooks saw, so only a result that is new in them counts.
        if (result && result !== noted.get(number)) {
            if (issue.status !== "running" && result !== issue.result) correctSlices(issue, result);
            finish(issue, result, time);
        }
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
 * @param {Set<string>} innerStages
 */
function followDelivery(run, issue, line, time, innerStages) {
    const { event, result, reason, isMoreLeft, agent } = line;
    if (event === "end") {
        // An orchestrator that waits for checks also ends, but has no result yet.
        if (result) finish(issue, result, time);
        if (result) Object.assign(issue, { reason, isMoreLeft });
        return;
    }
    // One issue at a time, so an earlier one that has no result yet has none to come.
    for (const other of run.issues) {
        if (other !== issue && other.visits[DELIVERY] && other.status === "running") {
            other.status = "stopped";
        }
    }
    run.stage = undefined;
    // After a result, the human may have merged or closed it.
    if (issue.status !== "running") issue.hasCurrentPullRequest = false;
    if (!agent) {
        const history = issue.history.filter(({ stage }) => !innerStages.has(stage));
        Object.assign(issue, { visits: {}, history, stage: undefined, since: time });
        // An orchestrator that is continued may have merged its slice already.
        issue.isSliceOpen = true;
    }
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
    visit(issue, stage, time, isNewRound);
    Object.assign(issue, { stage, since: time, status: "running" });
    Object.assign(issue, { result: undefined, pushedAt: undefined });
}

/**
 * @param {RunProgress} run
 * @param {LogLine} line
 */
function followWork(run, { issue: number, pr, pushedAt }) {
    const issue = run.issues.find((other) => other.number === number);
    if (!issue) return;
    if (pr) Object.assign(issue, { pr, hasCurrentPullRequest: true });
    const time = Date.parse(pushedAt ?? "");
    // The hook writes on its own, so the next stage may have started before this line.
    if (time >= issue.since) issue.pushedAt = time;
}

/**
 * @param {IssueProgress} issue
 * @param {string} stage
 * @param {number} time
 * @param {boolean} [isNewRound]
 */
function visit(issue, stage, time, isNewRound = true) {
    const before = issue.visits[stage];
    if (before) endVisit(before, time);
    const rounds = (before?.rounds ?? 0) + (isNewRound ? 1 : 0);
    const latest = { stage, round: rounds, start: time };
    if (stage !== DELIVERY) issue.history.push(latest);
    const spent = before?.spent ?? 0;
    issue.visits[stage] = { rounds, since: time, spent, isRunning: true, latest };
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
 * @param {IssueProgress} issue
 * @param {string} result
 * @param {number} time
 */
function finish(issue, result, time) {
    for (const visited of Object.values(issue.visits)) endVisit(visited, time);
    const status = statusAfter(result);
    // The notes repeat a result later, and the order of the finished issues must not change by that.
    const since = issue.result === result ? issue.since : time;
    Object.assign(issue, { status, result, since });
}

/**
 * A later plan has the slices in the same order, but not the pull requests that merged them.
 * @param {IssueProgress} issue
 * @param {Slice[]} planned
 */
function planSlices(issue, planned) {
    issue.slices = planned.map((slice, index) => ({
        ...slice,
        pr: slice.isMerged ? issue.slices[index]?.pr : undefined,
    }));
}

/**
 * One delivery merges one slice, and `merged` means that nothing of the issue is left.
 * @param {IssueProgress} issue
 * @param {string | undefined} result
 */
function mergeSlices(issue, result) {
    // An orchestrator can report twice about the same end.
    if (!result || !issue.isSliceOpen) return;
    const current = issue.slices.find(({ isMerged }) => !isMerged);
    // Only the next plan tells that the human has merged it, and that plan has no link.
    if (result === READY && current) current.pr = issue.pr;
    if (!MERGED_RESULTS.has(result)) return;
    issue.isSliceOpen = false;
    issue.slicesBefore = issue.slices.map((slice) => ({ ...slice }));
    if (current) Object.assign(current, { isMerged: true, pr: issue.pr });
    if (result === DONE) for (const slice of issue.slices) slice.isMerged = true;
}

/**
 * The coordinator compares a result with GitHub, and the notes have the right one.
 * @param {IssueProgress} issue
 * @param {string} result
 */
function correctSlices(issue, result) {
    if (!issue.isSliceOpen) Object.assign(issue, { slices: issue.slicesBefore, isSliceOpen: true });
    mergeSlices(issue, result);
}

/**
 * @param {string} result
 * @returns {IssueStatus}
 */
function statusAfter(result) {
    if (result === DONE) return "finished";
    return result === NEXT_SLICE ? "queued" : "waiting";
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
    return {
        number,
        title: "",
        url,
        status: "queued",
        since: 0,
        visits: {},
        hasCurrentPullRequest: false,
        isSliceOpen: false,
        slices: [],
        slicesBefore: [],
        history: [],
    };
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
        summary: summarize(run, session),
        outerStage: describeOuterStage(run, stages, session),
        issues: sortIssues(run).map((issue) => {
            const { number, title, url, pr } = issue;
            const status = statusOf(issue, session);
            const steps = listSteps(issue, stages, session);
            const rounds = listRounds(issue, run, stages, end);
            const text = describeIssue(issue, stages, session);
            const task = describeTask(issue);
            const activity = describeActivity(issue, run, session);
            const slices = listSlices(issue);
            return {
                number,
                title,
                url,
                pr,
                status,
                steps,
                rounds,
                task,
                activity,
                slices,
                ...text,
            };
        }),
    };
}

/**
 * The finished issues in the order they were finished, and then the others in the order of the queue.
 * @param {RunProgress} run
 */
function sortIssues({ issues }) {
    const finished = issues.filter(({ status }) => status === "finished");
    const others = issues.filter(({ status }) => status !== "finished");
    return [...finished.toSorted((a, b) => a.since - b.since), ...others];
}

/**
 * @param {IssueProgress} issue
 * @returns {SliceView[]}
 */
function listSlices({ slices }) {
    const current = slices.findIndex(({ isMerged }) => !isMerged);
    return slices.map(({ title, isMerged, pr }, index) => {
        const ahead = index === current ? "current" : "later";
        return { title, pr, state: isMerged ? "merged" : ahead };
    });
}

/**
 * Such as `Slice 2 of 4`. Missing if the issue is one pull request, or nothing of it is left.
 * @param {IssueProgress} issue
 */
function describeSlice({ slices }) {
    const current = slices.findIndex(({ isMerged }) => !isMerged);
    return current === -1 ? undefined : `Slice ${current + 1} of ${slices.length}`;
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
        from: formatClock(start, utcOffset),
        to: end === undefined ? undefined : formatClock(end, utcOffset),
        time: formatDuration(last - start),
        result,
    };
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
function describeTask({ status, result, reason, isMoreLeft = false, url, pr, slices }) {
    if (status === "stopped") {
        const text = "The run went on without a result for this issue.";
        return { text, action: "Look at the issue ↗", url, isToContinue: true };
    }
    if (status !== "waiting") return undefined;
    if (result === READY) {
        const text =
            MERGE_REASONS.get(reason ?? "") ?? "Only the merge is missing. It's left to you.";
        const hasMoreSlices = isMoreLeft || slices.filter(({ isMerged }) => !isMerged).length > 1;
        return {
            text: hasMoreSlices ? `${text} The next slice can start after that.` : text,
            action: reason === NEEDS_APPROVAL ? "Approve on GitHub ↗" : "Merge on GitHub ↗",
            url: pr ?? url,
            isToContinue: hasMoreSlices,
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
        progress: `${done} of ${total} merged`,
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
    const isRunning = statusOf(issue, session) === "running";
    return steps.map(({ id, name, color }, index) => {
        const visited = issue.visits[id];
        if (!visited) {
            // An issue that waits for the human can still go on with the stages after the last one.
            const isSkipped = issue.status === "finished" || index < last;
            return { id, name, color, state: isSkipped ? "skipped" : "ahead", rounds: 0 };
        }
        const { rounds, latest } = visited;
        const result = visited.result ?? inferResult(issue, latest, stages);
        const time = describeTimeSpent(visited, isRunning ? session.now : undefined);
        const state = !visited.isRunning ? "finished" : isRunning ? "running" : "paused";
        return { id, name, color, state, time, rounds, result };
    });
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
 * Where an issue is, such as `Review, slice 2 of 4, round 2 of 3, 14 min`.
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
    const round = visited.rounds > 1 && describeRound(visited.rounds, stage);
    const name = [
        stage.name,
        ...[describeSlice(issue), round].map((text) => text && text.toLowerCase()),
    ]
        .filter(Boolean)
        .join(", ");
    if (visited.isRunning) return `${name}, ${time}`;
    return `${name} finished${visited.result ? `: ${visited.result}` : ""}, ${time} ago`;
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
            return { headline: "Queued", detail: describeQueued(issue, stages) };
        case "finished":
            return { headline: "Merged", time };
        case "waiting":
            return {
                headline: TASKS.get(issue.result ?? "") ?? "Waits for you",
                detail: describeSlice(issue),
                time,
            };
        case "stopped":
            return { headline: `Stopped at ${name}`, detail: describeSlice(issue) };
        default:
            return { headline: name, ...describeCurrentStage(issue, stages, session) };
    }
}

/**
 * @param {IssueProgress} issue
 * @param {Stage[]} stages
 */
function describeQueued(issue, stages) {
    if (issue.result !== NEXT_SLICE) return describeClarified(issue, stages);
    const slice = describeSlice(issue);
    return slice ? `${slice} is next` : "One slice merged, the next one follows";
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
    const detail =
        [describeSlice(issue), round, end, !isAlive && "Paused"].filter(Boolean).join(" · ") ||
        undefined;
    return { detail, time: isAlive && !hasEnded ? time : undefined };
}

/**
 * What goes on within the current stage, such as `PR #153, last push 10:49 · Last active 20 s ago`.
 * An agent can be quiet for minutes during a long test run, so this never calls it stuck.
 * @param {IssueProgress} issue
 * @param {RunProgress} run
 * @param {Session} session
 */
function describeActivity(issue, { utcOffset }, { now, isAlive, lastActive }) {
    // Clarify looks at several issues at once, and the last activity doesn't say at which one.
    const isDelivered = issue.visits[DELIVERY]?.isRunning;
    if (!isAlive || !isDelivered || !issue.visits[issue.stage ?? ""]?.isRunning) return undefined;
    const active = lastActive === undefined ? undefined : describeLastActive(now - lastActive);
    return [describeWork(issue, utcOffset), active].filter(Boolean).join(" · ") || undefined;
}

/**
 * @param {IssueProgress} issue
 * @param {number} utcOffset
 */
function describeWork({ pr, hasCurrentPullRequest, pushedAt }, utcOffset) {
    const name = hasCurrentPullRequest && pr && `PR #${numberOfPullRequest(pr)}`;
    if (!pushedAt) return name || undefined;
    const clock = formatClock(pushedAt, utcOffset);
    return name ? `${name}, last push ${clock}` : `Last push ${clock}`;
}

/** @param {string} url */
export function numberOfPullRequest(url) {
    return PULL_REQUEST_NUMBER.exec(url)?.[0];
}

/** @param {number} milliseconds */
function describeLastActive(milliseconds) {
    if (milliseconds < ACTIVITY_STEP_MS) return "Active now";
    if (milliseconds >= MINUTE_MS) return `Last active ${formatDuration(milliseconds)} ago`;
    const steps = Math.floor(milliseconds / ACTIVITY_STEP_MS);
    return `Last active ${(steps * ACTIVITY_STEP_MS) / SECOND_MS} s ago`;
}

/**
 * @param {string | undefined} id
 * @param {Stage[]} stages
 */
function nameOf(id, stages) {
    return stages.find((stage) => stage.id === id)?.name ?? "Start";
}
