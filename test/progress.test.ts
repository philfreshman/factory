import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { readStages } from "../plugin/hooks/blueprint.mjs";
import {
    createView,
    followRun,
    formatDuration,
    isAtWork,
    type LogLine,
    readLines,
} from "../plugin/hooks/progress.mjs";

const REPOSITORY = "https://github.com/owner/repo";
const stages = readStages(readFileSync(new URL("../plugin/factory.yaml", import.meta.url), "utf8"));
const START = Date.parse("2026-12-27T19:00:00+01:00");
const MINUTE = 60_000;

/** Gives every line a time, one minute after the line before. */
const log = (...lines: Omit<LogLine, "time">[]): LogLine[] =>
    lines.map((line, index) => ({
        time: new Date(START + index * MINUTE).toISOString(),
        ...line,
    }));

/** The view one minute after the last line. */
function show(lines: LogLine[], session: { isAlive?: boolean; isAsking?: boolean } = {}) {
    const now = START + lines.length * MINUTE;
    const run = followRun(lines, stages, REPOSITORY);
    return createView(run, stages, { now, isAlive: true, isAsking: false, ...session });
}

const start = (stage: string, issue = 64) => ({ event: "start" as const, issue, stage });
const end = (stage: string, result?: string, issue = 64) => ({
    event: "end" as const,
    issue,
    stage,
    result,
    agent: "a1",
});
const queue = (results: Record<number, string | undefined>, isEnded = false) => ({
    event: "queue" as const,
    isEnded,
    issues: Object.entries(results).map(([number, result]) => ({
        number: Number(number),
        title: `Title ${number}`,
        url: `${REPOSITORY}/issues/${number}`,
        result,
    })),
});
const statesOf = (lines: LogLine[], session = {}) =>
    Object.fromEntries(
        (show(lines, session).issues[0]?.steps ?? []).map(({ name, state }) => [name, state]),
    );

describe("the row", () => {
    test("names the issue, its stage, the time in it and what is queued", () => {
        const lines = log(
            queue({ 64: undefined, 65: undefined, 66: undefined }),
            start("delivery"),
            start("implement"),
        );
        expect(show(lines).row).toBe("#64 Implement, 1 min · 2 queued");
    });

    test("says that a question waits for the human", () => {
        const lines = log(queue({ 64: undefined }), start("delivery"), start("implement"));
        expect(show(lines, { isAsking: true }).row).toBe(
            "Waiting for your answer · #64 Implement, 1 min",
        );
    });

    test("doesn't show an interrupted run as running", () => {
        const lines = log(queue({ 64: undefined }), start("delivery"), start("implement"));
        const view = show(lines, { isAlive: false });
        expect(view.row).toBe("Paused · #64 Implement");
        expect(view.isGoingOn).toBe(false);
        expect(view.summary.alert).toBe("Paused");
        expect(view.issues[0]).toMatchObject({
            status: "paused",
            headline: "Implement",
            detail: "Paused",
        });
        expect(view.issues[0]?.time).toBeUndefined();
        expect(statesOf(lines, { isAlive: false }).Implement).toBe("paused");
    });

    test("is gone after a run that leaves nothing for the human", () => {
        const lines = log(
            queue({ 64: undefined }),
            start("delivery"),
            end("delivery", "merged"),
            queue({ 64: "merged" }, true),
        );
        expect(show(lines).row).toBeUndefined();
    });

    test("stays while an issue waits for the human", () => {
        const lines = log(
            queue({ 64: undefined }),
            start("delivery"),
            end("delivery", "ready"),
            queue({ 64: "ready" }, true),
        );
        expect(show(lines).row).toBe("1 needs you");
    });

    test("doesn't show without a run", () => {
        expect(show([]).row).toBeUndefined();
    });
});

describe("an issue", () => {
    test("counts a round when another stage led back to it", () => {
        const lines = log(
            start("delivery"),
            start("implement"),
            end("implement", "pushed"),
            start("review"),
            end("review", "changes"),
            { ...start("implement"), agent: "a2" },
            end("implement", "pushed"),
            start("review"),
        );
        const { row, issues } = show(lines);
        expect(row).toBe("#64 Review, round 2 of 3, 1 min");
        expect(issues[0]).toMatchObject({
            headline: "Review",
            detail: "Round 2 of 3",
            time: "1 min",
        });
    });

    test("doesn't count a message to a worker that is still at it", () => {
        const lines = log(start("delivery"), start("implement"), {
            ...start("implement"),
            agent: "a2",
        });
        expect(show(lines).issues[0]).toMatchObject({ headline: "Implement", time: "2 min" });
        expect(show(lines).issues[0]?.detail).toBeUndefined();
    });

    test("shows skipped stages apart from finished ones", () => {
        const lines = log(
            start("delivery"),
            start("triage"),
            end("triage", "implement"),
            start("implement"),
        );
        expect(statesOf(lines)).toMatchObject({
            Triage: "finished",
            Plan: "skipped",
            Implement: "running",
            Review: "ahead",
        });
    });

    test("doesn't call the stages skipped that an answer can still lead to", () => {
        const lines = log(
            start("delivery"),
            start("triage"),
            end("triage", "blocked"),
            end("delivery", "waiting"),
        );
        expect(statesOf(lines)).toMatchObject({ Triage: "finished", Plan: "ahead", Land: "ahead" });
        expect(show(lines).issues[0]?.headline).toBe("Waits for your answer");
    });

    test("adds up the time of all rounds of a stage, and of the whole issue", () => {
        const lines = log(
            start("delivery"),
            start("implement"),
            end("implement", "pushed"),
            start("review"),
            end("review", "changes"),
            start("implement"),
            end("implement", "pushed"),
            end("delivery", "ready"),
        );
        const [issue] = show(lines).issues;
        expect(issue?.time).toBe("7 min");
        expect(issue?.steps.find(({ name }) => name === "Implement")).toEqual({
            id: "implement",
            name: "Implement",
            color: "pink",
            state: "finished",
            time: "2 min",
            rounds: 2,
            result: "pushed",
        });
    });

    test("ends a skill when the next stage starts", () => {
        const lines = log(start("delivery"), start("recap"), start("refine"));
        expect(statesOf(lines)).toMatchObject({ Recap: "finished", Refine: "running" });
    });

    test("keeps a result when the same end is recorded twice", () => {
        const lines = log(
            start("delivery"),
            start("implement"),
            end("implement", "pushed"),
            end("implement"),
        );
        expect(show(lines).issues[0]).toMatchObject({
            headline: "Implement",
            detail: "pushed 2 min ago",
        });
    });

    test("is merged, with its pull request and no stage running", () => {
        const pr = `${REPOSITORY}/pull/146`;
        const lines = log(start("delivery"), start("land"), { ...end("delivery", "merged"), pr });
        expect(show(lines).issues[0]).toMatchObject({
            status: "finished",
            headline: "Merged",
            pr,
        });
        expect(Object.values(statesOf(lines))).not.toContain("running");
    });

    test("goes on while its orchestrator waits for checks", () => {
        const lines = log(start("delivery"), start("land"), end("delivery"));
        expect(show(lines).issues[0]?.status).toBe("running");
    });

    test("keeps its result when the notes lag behind", () => {
        const lines = log(
            queue({ 64: undefined, 65: undefined }),
            start("delivery"),
            end("delivery", "waiting"),
            queue({ 64: undefined, 65: undefined }),
        );
        expect(show(lines).issues.map(({ status }) => status)).toEqual(["waiting", "queued"]);
    });

    test("starts over when it is delivered again", () => {
        const lines = log(
            queue({ 64: undefined }),
            start("delivery"),
            start("review"),
            end("delivery", "waiting"),
            queue({ 64: "waiting" }),
            start("delivery"),
            queue({ 64: "waiting" }),
        );
        expect(show(lines).issues[0]).toMatchObject({
            status: "running",
            headline: "Start",
            time: "2 min",
        });
    });

    test("has stopped if the next one started before it had a result", () => {
        const lines = log(start("delivery"), start("implement"), start("delivery", 65));
        expect(show(lines).issues.map(({ headline }) => headline)).toEqual([
            "Stopped at Implement",
            "Start",
        ]);
        expect(statesOf(lines).Implement).toBe("paused");
    });
});

describe("the graph of an issue", () => {
    const graphOf = (lines: LogLine[], session = {}) => show(lines, session).issues[0]?.graph;
    const stateIn = (lines: LogLine[], session = {}) =>
        Object.fromEntries(
            (graphOf(lines, session)?.steps ?? []).map(({ id, state }) => [id, state]),
        );
    const intoReview = [
        start("clarify"),
        end("clarify", "implement"),
        queue({ 64: undefined }),
        start("delivery"),
        start("triage"),
        end("triage", "implement"),
        start("implement"),
        end("implement", "pushed"),
        start("review"),
    ];

    test("has a state for every stage of the blueprint", () => {
        expect(stateIn(log(...intoReview))).toEqual({
            start: "finished",
            clarify: "finished",
            delivery: "running",
            "delivery-start": "finished",
            triage: "finished",
            plan: "skipped",
            implement: "finished",
            review: "running",
            recap: "ahead",
            refine: "ahead",
            land: "ahead",
            "delivery-end": "ahead",
            "batch-recap": "ahead",
            "batch-refine": "ahead",
            end: "ahead",
        });
    });

    test("counts how often the issue took each transition", () => {
        const lines = log(
            ...intoReview,
            end("review", "changes"),
            start("implement"),
            end("implement", "pushed"),
            start("review"),
        );
        expect(graphOf(lines)?.taken).toEqual({
            "start->clarify": 1,
            "clarify->delivery": 1,
            "delivery-start->triage": 1,
            "triage->implement": 1,
            "implement->review": 2,
            "review->implement": 1,
        });
    });

    test("is at the start until the first worker starts", () => {
        const lines = log(start("delivery"));
        expect(stateIn(lines)).toMatchObject({ clarify: "skipped", "delivery-start": "running" });
        expect(graphOf(lines)?.taken).not.toHaveProperty("clarify->delivery");
    });

    test("shows an interrupted stage as paused", () => {
        const lines = log(...intoReview);
        expect(stateIn(lines, { isAlive: false })).toMatchObject({
            delivery: "paused",
            review: "paused",
        });
    });

    test("shows that a question of the current stage waits for the human", () => {
        const lines = log(...intoReview);
        expect(stateIn(lines, { isAsking: true })).toMatchObject({
            delivery: "waiting",
            review: "waiting",
            implement: "finished",
        });
    });

    test("ends with what the human has to do", () => {
        const lines = log(...intoReview, start("land"), end("delivery", "ready"));
        expect(stateIn(lines)).toMatchObject({ delivery: "waiting", "delivery-end": "waiting" });
        expect(graphOf(lines)?.taken).toMatchObject({ "land->delivery-end": 1 });
    });

    test("ends when the change is merged", () => {
        const lines = log(
            ...intoReview,
            start("land"),
            end("delivery", "merged"),
            queue({ 64: "merged" }, true),
        );
        expect(stateIn(lines)).toMatchObject({
            delivery: "finished",
            refine: "skipped",
            "delivery-end": "finished",
            "batch-recap": "skipped",
            end: "finished",
        });
    });

    test("starts over with a new orchestrator, but keeps Clarify", () => {
        const lines = log(...intoReview, end("delivery", "waiting"), start("delivery"));
        expect(stateIn(lines)).toMatchObject({
            clarify: "finished",
            "delivery-start": "running",
            review: "ahead",
        });
        expect(graphOf(lines)?.taken).toEqual({ "start->clarify": 1, "clarify->delivery": 1 });
    });

    test("is missing while the issue is queued", () => {
        expect(graphOf(log(queue({ 64: undefined })))).toBeUndefined();
    });
});

describe("the graph of the run", () => {
    const stateIn = (lines: LogLine[], session = {}) =>
        Object.fromEntries(
            (show(lines, session).graph?.steps ?? []).map(({ id, state }) => [id, state]),
        );
    const batchRecap = { event: "start" as const, stage: "batch-recap" };
    const batchRefine = { event: "start" as const, stage: "batch-refine" };

    test("shows Clarify while its workers look at the issues", () => {
        const lines = log(start("clarify", 64), start("clarify", 65), end("clarify", "plan", 64));
        expect(stateIn(lines)).toEqual({
            start: "finished",
            clarify: "running",
            delivery: "ahead",
            "batch-recap": "ahead",
            "batch-refine": "ahead",
            end: "ahead",
        });
    });

    test("waits for the answers to the questions of Clarify", () => {
        const lines = log(start("clarify"), end("clarify", "blocked"));
        expect(stateIn(lines, { isAsking: true }).clarify).toBe("waiting");
    });

    test("shows the stage that looks at several issues", () => {
        const lines = log(
            queue({ 64: undefined, 65: undefined }),
            start("delivery"),
            end("delivery", "merged"),
            batchRecap,
            batchRefine,
        );
        expect(stateIn(lines)).toMatchObject({
            delivery: "finished",
            "batch-recap": "finished",
            "batch-refine": "running",
        });
        expect(show(lines).graph?.taken).toMatchObject({
            "delivery->batch-recap": 1,
            "batch-recap->batch-refine": 1,
        });
    });

    test("gives way to the graph of the next issue, for which the batch is ahead again", () => {
        const lines = log(start("delivery"), batchRecap, start("delivery", 65));
        const view = show(lines);
        expect(view.graph).toBeUndefined();
        const steps = view.issues[1]?.graph?.steps ?? [];
        expect(steps.find(({ id }) => id === "batch-recap")?.state).toBe("ahead");
    });

    test("is gone once the run has ended", () => {
        expect(show(log(queue({ 64: "merged" }, true))).graph).toBeUndefined();
    });
});

describe("the summary", () => {
    const lines = log(
        queue({ 64: undefined, 65: undefined, 66: undefined }),
        start("delivery"),
        end("delivery", "merged"),
        start("delivery", 65),
        end("delivery", "ready", 65),
    );

    test("counts what is done and what needs the human, with the time of the run", () => {
        expect(show(lines).summary).toEqual({
            alert: undefined,
            progress: "1 of 3 done",
            request: "1 needs you",
            time: "5 min",
            done: 1,
            waiting: 1,
            total: 3,
        });
    });

    test("stops the time when nobody is at work", () => {
        expect(show(lines, { isAlive: false }).summary).toMatchObject({
            alert: "Paused",
            time: "4 min",
        });
    });

    test("names a stage that looks at several issues", () => {
        const recap = { event: "start" as const, stage: "batch-recap" };
        expect(show(log(queue({ 64: undefined }), recap)).outerStage).toBe("Batch recap, 1 min");
    });
});

describe("the rounds", () => {
    test("have a time of day, and a number from the second one on", () => {
        const lines = log(
            start("delivery"),
            start("review"),
            end("review", "changes"),
            start("implement"),
            start("review"),
        );
        const [issue] = show(lines).issues;
        expect(issue?.rounds.map(({ name, result }) => [name, result])).toEqual([
            ["Review", "changes"],
            ["Implement", undefined],
            ["Review, round 2", undefined],
        ]);
        expect(issue?.rounds[0]).toMatchObject({ from: "18:01", to: "18:02", time: "1 min" });
        expect(issue?.rounds[2]).toMatchObject({ from: "18:04", to: undefined });
    });

    test("show the time of day of the human", () => {
        const time = "2026-12-27T19:09:05+01:00";
        const run = followRun([{ time, ...start("implement") }], stages, REPOSITORY);
        const now = Date.parse(time);
        const view = createView(run, stages, { now, isAlive: true, isAsking: false });
        expect(view.issues[0]?.rounds[0]?.from).toBe("19:09");
    });

    test("of an earlier delivery are gone when it is delivered again", () => {
        const lines = log(
            start("clarify"),
            end("clarify", "plan"),
            start("delivery"),
            start("review"),
            end("delivery", "waiting"),
            start("delivery"),
            start("triage"),
        );
        expect(show(lines).issues[0]?.rounds.map(({ stage }) => stage)).toEqual(["triage"]);
    });

    test("take the result of the delivery if a skill was the last one", () => {
        const lines = log(start("delivery"), start("land"), end("delivery", "merged"));
        expect(show(lines).issues[0]?.rounds.at(-1)?.result).toBe("merged");
        const waiting = log(start("delivery"), start("recap"), end("delivery", "waiting"));
        expect(show(waiting).issues[0]?.rounds.at(-1)?.result).toBeUndefined();
    });

    test("of Clarify are one for all issues, and end with the last of them", () => {
        const lines = log(
            start("clarify"),
            start("clarify", 65),
            end("clarify", "plan"),
            end("clarify", "implement", 65),
            start("delivery"),
            { event: "start", stage: "batch-recap" },
            start("delivery", 65),
        );
        expect(show(lines).outerRounds).toMatchObject([
            { stage: "clarify", from: "18:00", to: "18:03" },
            { stage: "batch-recap", from: "18:05", to: "18:06" },
        ]);
    });
});

test("a queued issue tells what Clarify found", () => {
    const lines = log(queue({ 64: undefined }), start("clarify"), end("clarify", "plan"));
    expect(show(lines).issues[0]).toMatchObject({ status: "queued", detail: "Clarified: plan" });
});

describe("what the human has to do", () => {
    const pr = `${REPOSITORY}/pull/146`;
    test.each([
        ["deploys", /deploys or releases/, "Merge on GitHub ↗"],
        ["project rule", /CLAUDE\.md/, "Merge on GitHub ↗"],
        ["needs approval", /approval/, "Approve on GitHub ↗"],
        [undefined, /Only the merge is missing/, "Merge on GitHub ↗"],
    ])("names why a merge is left to them: %s", (reason, text, action) => {
        const lines = log(start("delivery"), { ...end("delivery", "ready"), reason, pr });
        expect(show(lines).issues[0]).toMatchObject({
            headline: "Merge left to you",
            task: { text: expect.stringMatching(text), action, url: pr, isToContinue: false },
        });
    });

    test("is an answer on the issue, and then going on with it", () => {
        const lines = log(start("delivery"), end("delivery", "waiting"));
        expect(show(lines).issues[0]?.task).toMatchObject({
            url: `${REPOSITORY}/issues/64`,
            isToContinue: true,
        });
    });

    test("is nothing for a merged issue", () => {
        const lines = log(start("delivery"), end("delivery", "merged"));
        expect(show(lines).issues[0]?.task).toBeUndefined();
    });
});

test("the axis of a long run has only a few times on it", () => {
    const lines = log(start("delivery"), start("implement"));
    const run = followRun(lines, stages, REPOSITORY);
    const now = START + 200 * MINUTE;
    const { ticks } = createView(run, stages, { now, isAlive: true, isAsking: false });
    expect(ticks.map(({ label }) => label)).toEqual(["18:00", "19:00", "20:00", "21:00"]);
});

test("a new run replaces the one that has ended", () => {
    const lines = log(queue({ 64: "merged" }, true), queue({ 70: undefined }));
    expect(show(lines).issues.map(({ number }) => number)).toEqual([70]);
});

describe("somebody is at work", () => {
    const run = followRun(log(start("delivery"), start("implement")), stages, REPOSITORY);
    const later = run.lastEvent + 10 * MINUTE;
    test.each([
        ["while a worker runs", { now: later, hasWorker: true, isIdle: false }, true],
        ["right after a line", { now: run.lastEvent + 1000, hasWorker: false, isIdle: true }, true],
        ["not once the session is idle", { now: later, hasWorker: false, isIdle: true }, false],
        [
            "not when the session does something else",
            { now: later, hasWorker: false, isIdle: false },
            false,
        ],
    ])("%s", (_name, session, expected) => {
        expect(isAtWork(run, session)).toBe(expected);
    });
});

test("skips a line that is only half written", () => {
    expect(readLines('{"event":"start"}\n{"event":"en')).toEqual([{ event: "start" }]);
});

test.each([
    [20_000, "<1 min"],
    [14 * MINUTE, "14 min"],
    [65 * MINUTE, "1 h 5 min"],
])("writes %i ms as %s", (milliseconds, text) => {
    expect(formatDuration(milliseconds)).toBe(text);
});
