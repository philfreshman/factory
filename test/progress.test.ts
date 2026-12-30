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
    type Session,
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
function show(lines: LogLine[], session: Partial<Session> = {}) {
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

test("the tokens of a turn change nothing about how the run stands", () => {
    const lines = log(start("delivery"), start("implement"), end("implement", "pushed"));
    const tokens = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 };
    const time = new Date(START + 9 * MINUTE).toISOString();
    const usage = { time, event: "usage" as const, issue: 64, stage: "implement", tokens };
    expect(followRun([...lines, usage], stages, REPOSITORY)).toEqual(
        followRun(lines, stages, REPOSITORY),
    );
});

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

describe("work within a stage", () => {
    const pr = `${REPOSITORY}/pull/153`;
    const at = (minute: number) => new Date(START + minute * MINUTE).toISOString();
    const push = (minute: number) => ({ event: "push" as const, issue: 64, pushedAt: at(minute) });
    const opened = { event: "pull-request" as const, issue: 64, pr };
    const running = [start("delivery"), start("implement")];
    const activityOf = (lines: LogLine[], session = {}) => show(lines, session).issues[0]?.activity;

    test("shows the pull request and the last push while the stage runs", () => {
        const lines = log(...running, push(2), opened, push(4));
        expect(activityOf(lines)).toBe("PR #153, last push 18:04");
        expect(show(lines).issues[0]?.pr).toBe(pr);
        expect(activityOf(log(...running, push(2)))).toBe("Last push 18:02");
    });

    test("changes neither the stage nor its result or its rounds", () => {
        const rest = [end("implement", "pushed"), start("review")];
        const [withWork, without] = [
            [...running, push(2), opened, ...rest],
            [...running, queue({ 64: undefined }), queue({ 64: undefined }), ...rest],
        ].map((lines) => show(log(...lines)).issues[0]);
        expect(withWork?.steps).toEqual(without?.steps);
        expect(withWork?.rounds).toEqual(without?.rounds);
        expect(withWork?.headline).toBe("Review");
    });

    test("shows the pull request in the later stages too, and a push only in its own round", () => {
        const round = [...running, push(2), opened, end("implement", "pushed")];
        expect(activityOf(log(...round))).toBeUndefined();
        const review = [...round, start("review")];
        expect(activityOf(log(...review))).toBe("PR #153");
        const next = [...review, end("review", "changes"), start("implement")];
        expect(activityOf(log(...next))).toBe("PR #153");
        // The hook writes on its own, so the line of a push can come after the next start.
        expect(activityOf(log(...next, push(2)))).toBe("PR #153");
        expect(activityOf(log(...next, push(8)))).toBe("PR #153, last push 18:08");
    });

    test("shows a pull request that only the report of its stage names", () => {
        const reported = { ...end("implement", "pushed"), pr };
        expect(activityOf(log(...running, reported, start("review")))).toBe("PR #153");
    });

    test("doesn't call a pull request open that the human may have merged since", () => {
        const ended = [...running, opened, { ...end("delivery", "partly merged"), pr }];
        for (const again of [start("delivery"), { ...start("delivery"), agent: "a1" }]) {
            const lines = log(...ended, again, start("implement"));
            expect(activityOf(lines)).toBeUndefined();
            expect(activityOf([...lines, ...log(push(9))])).toBe("Last push 18:09");
            expect(show(lines).issues[0]?.pr).toBe(pr);
        }
    });

    test("keeps the pull request open while its orchestrator waits for checks", () => {
        const waiting = [...running, opened, end("delivery")];
        const again = { ...start("delivery"), agent: "a1" };
        expect(activityOf(log(...waiting, again, start("land")))).toBe("PR #153");
    });

    test("tells when an agent was last active, without calling it stuck", () => {
        const now = START + 2 * MINUTE;
        const seen = (seconds: number) =>
            activityOf(log(...running), { lastActive: now - seconds * 1000 });
        expect(seen(4)).toBe("Active now");
        expect(seen(27)).toBe("Last active 20 s ago");
        expect(seen(200)).toBe("Last active 3 min ago");
        const lines = log(...running, opened);
        expect(activityOf(lines, { lastActive: START })).toBe("PR #153 · Last active 3 min ago");
    });

    test("isn't shown while nobody is at work, or for an issue without news", () => {
        const lines = log(...running, push(2), opened);
        expect(activityOf(lines, { isAlive: false, lastActive: START })).toBeUndefined();
        expect(activityOf(log(...running))).toBeUndefined();
    });

    test("of an issue that the run doesn't know adds none", () => {
        expect(show(log(...running, { ...push(2), issue: 99 })).issues).toHaveLength(1);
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
            progress: "1 of 3 merged",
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

describe("the order of the issues", () => {
    const numbersOf = (lines: LogLine[]) => show(lines).issues.map(({ number }) => number);
    const lines = log(
        start("delivery", 68),
        end("delivery", "merged", 68),
        start("delivery", 67),
        end("delivery", "merged", 67),
        start("delivery", 70),
    );

    test("is the one they were finished in, and then the one of the queue", () => {
        const notes = queue({ 67: undefined, 68: undefined, 69: undefined, 70: undefined });
        const first = log({ ...notes, issues: notes.issues.toReversed() });
        expect(numbersOf([...first, ...lines])).toEqual([68, 67, 70, 69]);
    });

    test("stays when the notes repeat the results later", () => {
        const notes = queue({ 67: "merged", 68: "merged", 69: undefined, 70: undefined });
        const later = { ...notes, time: new Date(START + 9 * MINUTE).toISOString() };
        expect(numbersOf([...lines, later])).toEqual([68, 67, 69, 70]);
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

describe("an issue in slices", () => {
    const merged = [queue({ 64: undefined }), start("delivery"), end("delivery", "next slice")];

    test("stays in the queue between two slices, and needs nothing from the human", () => {
        const lines = log(...merged, queue({ 64: "next slice" }));
        const view = show(lines);
        expect(view.summary).toMatchObject({ done: 0, waiting: 0 });
        expect(view.issues[0]).toMatchObject({
            status: "queued",
            headline: "Queued",
            detail: "One slice merged, the next one follows",
        });
        expect(view.issues[0]?.task).toBeUndefined();
    });

    test("says which slice it is at, and links the ones that are merged", () => {
        const pr = `${REPOSITORY}/pull/70`;
        const slices = ["Store", "Show", "Search"].map((title) => ({ title, isMerged: false }));
        const planned = [
            queue({ 64: undefined }),
            start("delivery"),
            start("plan"),
            { ...end("plan"), slices },
            start("implement"),
        ];
        expect(show(log(...planned)).row).toBe("#64 Implement, slice 1 of 3, 1 min");
        expect(show(log(...planned)).issues[0]?.detail).toBe("Slice 1 of 3");

        const ended = { ...end("delivery", "next slice"), pr };
        // The same end can be recorded twice, and merges only one slice.
        const between = [...planned, ended, ended];
        expect(show(log(...between)).issues[0]).toMatchObject({
            detail: "Slice 2 of 3 is next",
            slices: [
                { title: "Store", state: "merged", pr },
                { title: "Show", state: "current" },
                { title: "Search", state: "later" },
            ],
        });

        const replanned = slices.map((slice, index) => ({ ...slice, isMerged: index === 0 }));
        const next = [
            ...between,
            start("delivery"),
            start("plan"),
            { ...end("plan"), slices: replanned },
        ];
        expect(show(log(...next)).issues[0]?.slices[0]).toMatchObject({ state: "merged", pr });
        const done = show(log(...next, end("delivery", "merged"))).issues[0];
        expect(done?.slices.map(({ state }) => state)).toEqual(["merged", "merged", "merged"]);

        const ready = show(log(...next, end("delivery", "ready"))).issues[0];
        expect(ready).toMatchObject({ detail: "Slice 2 of 3", task: { isToContinue: true } });
    });

    test("merges no second slice when its orchestrator is continued", () => {
        const slices = ["Store", "Show"].map((title) => ({ title, isMerged: false }));
        const ended = end("delivery", "next slice");
        const lines = log(
            queue({ 64: undefined }),
            start("delivery"),
            start("plan"),
            { ...end("plan"), slices },
            ended,
            { ...start("delivery"), agent: "a1" },
            ended,
        );
        const states = show(lines).issues[0]?.slices.map(({ state }) => state);
        expect(states).toEqual(["merged", "current"]);
    });

    test("keeps the pull request of a slice that the human merged", () => {
        const pr = `${REPOSITORY}/pull/70`;
        const slices = ["Store", "Show"].map((title) => ({ title, isMerged: false }));
        const replanned = slices.map((slice, index) => ({ ...slice, isMerged: index === 0 }));
        const lines = log(
            queue({ 64: undefined }),
            start("delivery"),
            start("plan"),
            { ...end("plan"), slices },
            { ...end("delivery", "ready"), pr },
            start("delivery"),
            start("plan"),
            { ...end("plan"), slices: replanned },
        );
        expect(show(lines).issues[0]?.slices).toMatchObject([
            { state: "merged", pr },
            { state: "current" },
        ]);
    });

    test("follows the notes when they correct a result", () => {
        const slices = ["Store", "Show"].map((title) => ({ title, isMerged: false }));
        const planned = [
            queue({ 64: undefined }),
            start("delivery"),
            start("plan"),
            { ...end("plan"), slices },
        ];
        const statesAfter = (reported: string, noted: string) =>
            show(
                log(...planned, end("delivery", reported), queue({ 64: noted })),
            ).issues[0]?.slices.map(({ state }) => state);
        expect(statesAfter("next slice", "waiting")).toEqual(["current", "later"]);
        expect(statesAfter("merged", "waiting")).toEqual(["current", "later"]);
        expect(statesAfter("ready", "next slice")).toEqual(["merged", "current"]);
        expect(statesAfter("ready", "merged")).toEqual(["merged", "merged"]);
        expect(statesAfter("next slice", "next slice")).toEqual(["merged", "current"]);
    });

    test("forgets the slices when a new plan has none", () => {
        const slices = ["Store", "Show"].map((title) => ({ title, isMerged: false }));
        const lines = [start("delivery"), start("plan"), { ...end("plan"), slices }];
        expect(show(log(...lines, end("plan"))).issues[0]?.slices).toHaveLength(2);
        expect(show(log(...lines, { ...end("plan"), slices: [] })).issues[0]?.slices).toEqual([]);
    });

    test("offers to go on after a merge by the human if more is left without a plan", () => {
        const ready = (isMoreLeft: boolean) =>
            show(log(start("delivery"), { ...end("delivery", "ready"), isMoreLeft })).issues[0]
                ?.task;
        expect(ready(true)).toMatchObject({ isToContinue: true });
        expect(ready(false)).toMatchObject({ isToContinue: false });
    });

    test("is at work again with the next slice, and merged after the last one", () => {
        const next = [...merged, queue({ 64: "next slice" }), start("delivery"), start("triage")];
        expect(show(log(...next)).issues[0]).toMatchObject({
            status: "running",
            headline: "Triage",
        });
        const done = [...next, end("delivery", "merged")];
        expect(show(log(...done)).issues[0]?.status).toBe("finished");
    });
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
