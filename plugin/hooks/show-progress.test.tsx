// Draws the row and the panel of the mod without a session: `bun run test:mod`.

import type { On } from "claude-code";
import { expect, mock, test } from "claude-code/testing";

const HOME = "/home/me";
const SESSION = "s1";
const LOG = `${HOME}/.claude/factory/runs/owner/repo/${SESSION}.jsonl`;
const TRANSCRIPT = `${HOME}/.claude/projects/p/${SESSION}.jsonl`;
const AGENT_TRANSCRIPT = `${HOME}/.claude/projects/p/${SESSION}/subagents/agent-a1.jsonl`;
const START = Date.parse("2026-12-27T19:00:00Z");
const MINUTE = 60_000;
const POLL = 3000;

const BLUEPRINT = `
stages:
  - id: delivery
    name: Delivery
    kind: group
    worker: orchestrator
    stages:
      - id: plan
        name: Plan
        kind: work
        worker: planner

      - id: implement
        name: Implement
        kind: work
        worker: implementer

      - id: review
        name: Review
        kind: work
        worker: reviewer
`;

const line = (minute: number, rest: object) =>
    `${JSON.stringify({ time: new Date(START + minute * MINUTE).toISOString(), ...rest })}\n`;
const issue = (number: number) => ({
    number,
    title: `Title ${number}`,
    url: `https://github.com/owner/repo/issues/${number}`,
});

const ROW = {
    plugin: "factory",
    component: "AbovePrompt",
    props: {
        hasSurvey: false,
        isCollapsed: false,
        isWorking: false,
        maxRows: 3,
        bodyColumns: 80,
        scroll: { offset: 0, bodyRows: 3 },
        view: {},
    },
} as const;
const PANEL = {
    plugin: "factory",
    component: "Pane",
    requestId: "factory-progress",
    props: {
        title: "Factory",
        isFocused: false,
        bodyColumns: 40,
        placement: "dock",
        scroll: { offset: 0, bodyRows: 40 },
        view: {},
    },
} as const;
const WIDE_PANEL = {
    ...PANEL,
    props: { ...PANEL.props, bodyColumns: 140 },
} as const;

/** A session with a logbook that the test can add to, and agents that it can end. */
function mockSession(on: On, log: string) {
    const session = {
        log,
        agents: [{ id: "a1", type: "factory:orchestrator", status: "running" }],
        openedPanels: [] as string[],
        typed: "",
        toasts: [] as string[],
        /** When the agent last wrote to its transcript. */
        lastActive: undefined as number | undefined,
    };
    const folders: Record<string, string> = { runs: "owner", owner: "repo" };
    const clock = mock.clock(on, { now: START + MINUTE });
    mock.store(on);
    mock.env(on, { HOME });
    on("session.start", (_, e) => ({ cwd: e.cwd }));
    on("session.id", () => ({ value: SESSION }));
    on(
        "session.info",
        () => ({ value: { state: { status: "idle" }, transcriptPath: TRANSCRIPT } }) as never,
    );
    on("agent.list", () => ({ value: session.agents }) as never);
    on("command.register", (_, e) => ({ value: { command: e.name } }));
    on("ui.open", (_, e) => {
        session.openedPanels.push(e.id);
        return { value: { isPlaced: true } };
    });
    on("prompt.read", () => ({ value: { text: session.typed, cursor: 0 } }) as never);
    on("prompt.fill", (_, e) => {
        session.typed = e.text;
        return { isFilled: true, text: e.text, cursor: e.text.length };
    });
    on("ui.toast", (_, e) => {
        session.toasts.push(String(e.text));
        return { value: undefined } as never;
    });
    on("fs.exists", (_, e) => ({ value: e.path === LOG || e.path.endsWith("/runs") }));
    on("fs.stat", (_, e) => {
        if (e.path !== AGENT_TRANSCRIPT) {
            return { value: { mtimeMs: 1, size: 1, kind: "file" } } as never;
        }
        if (session.lastActive === undefined) throw new Error("ENOENT");
        return { value: { mtimeMs: session.lastActive, size: 1, kind: "file" } } as never;
    });
    on("fs.list", (_, e) => {
        const name = folders[e.path.split("/").at(-1) ?? ""];
        return { value: name ? [{ name, kind: "dir" }] : [] } as never;
    });
    on("fs.read", (_, e) => ({
        value: e.path.endsWith("factory.yaml") ? BLUEPRINT : session.log,
    }));
    on("ui.render", (engine, e) => {
        const { Text } = engine.ui.resolve(e);
        return <Text>engine</Text>;
    });

    return { session, clock };
}

const START_LINES =
    line(0, { event: "queue", isEnded: false, issues: [issue(64), issue(65)] }) +
    line(0, { event: "start", issue: 64, stage: "delivery" });
const IMPLEMENT_LINE = line(1, { event: "start", issue: 64, stage: "implement" });
const DESKTOP = { cwd: "/", surface: "desktop", isInteractive: true } as const;

test("the row follows the logbook, and can be hidden once nobody is at work", async ($, on) => {
    const { session, clock } = mockSession(on, START_LINES);
    await $.session.start(DESKTOP);
    const row = await $.ui.mount({ ...ROW, surface: "desktop" });
    const readRow = async () => (await row.find({ type: "Text" }))?.text;
    expect(await readRow()).toBe("engine");

    session.log += IMPLEMENT_LINE;
    await clock.advance(POLL);
    expect(await readRow()).toBe("Factory: #64 Implement, <1 min · 1 queued");

    session.agents = [];
    await clock.advance(MINUTE);
    expect(await readRow()).toBe("Factory: Paused · #64 Implement · 1 queued");
    await row.press({ key: "hide" });
    expect(await readRow()).toBe("engine");
    await row.unmount();
});

for (const surface of ["desktop", "terminal"] as const) {
    test(`the panel shows the current issue and what comes next (${surface})`, async ($, on) => {
        const { session, clock } = mockSession(on, START_LINES + IMPLEMENT_LINE);
        await $.session.start(DESKTOP);
        await clock.advance(POLL);
        const panel = await $.ui.mount({ ...PANEL, surface });
        for (const text of [
            "0 of 2 merged",
            "Running",
            "#64 Title 64",
            "Up next",
            "#65 Title 65",
        ]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        expect(await panel.find({ type: "Button", key: "all-merged" })).toBeUndefined();

        await panel.press({ key: "issue-64" });
        for (const text of ["#64 Title 64", "History", "19:01 – now"]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        expect(await panel.find({ type: "Text", text: "Up next" })).toBeUndefined();
        await panel.press({ key: "overview" });
        expect(await panel.find({ type: "Text", text: "Up next" })).toBeDefined();

        session.agents = [];
        await clock.advance(MINUTE);
        expect((await panel.find({ type: "Text", text: "Paused" }))?.text).toBe("Paused");
        await panel.unmount();
    });
}

for (const surface of ["desktop", "terminal", "vscode", "mobile"] as const) {
    test(`a wide panel shows the lists beside the issue (${surface})`, async ($, on) => {
        const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE);
        await $.session.start(DESKTOP);
        await clock.advance(POLL);
        const panel = await $.ui.mount({ ...WIDE_PANEL, surface });
        for (const text of ["Up next", "Merged", "History", "19:01 – now"]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        await panel.unmount();
    });
}

for (const surface of ["desktop", "terminal"] as const) {
    test(`the running stage shows what its agent published and when it was active (${surface})`, async ($, on) => {
        const { session, clock } = mockSession(on, START_LINES + IMPLEMENT_LINE);
        await $.session.start(DESKTOP);
        await clock.advance(POLL);
        const panel = await $.ui.mount({ ...PANEL, surface });
        const hasText = async (text: string) => Boolean(await panel.find({ type: "Text", text }));
        await panel.press({ key: "issue-64" });
        expect(await hasText("History")).toBe(true);

        const pr = "https://github.com/owner/repo/pull/153";
        const pushedAt = new Date(START + MINUTE).toISOString();
        session.log += line(1, { event: "push", issue: 64, agent: "a1", pushedAt });
        session.log += line(1, { event: "pull-request", issue: 64, agent: "a1", pr });
        session.lastActive = START + MINUTE;
        await clock.advance(POLL);
        expect(await hasText("PR #153, last push 19:01 · Active now")).toBe(true);

        await clock.advance(MINUTE);
        expect(await hasText("PR #153, last push 19:01 · Last active 1 min ago")).toBe(true);
        await panel.unmount();
    });
}

for (const surface of ["desktop", "terminal"] as const) {
    test(`an issue in slices lists them with the pull request of each (${surface})`, async ($, on) => {
        const slices = ["Store", "Show"].map((title) => ({ title, isMerged: false }));
        const pr = "https://github.com/owner/repo/pull/70";
        const { clock } = mockSession(
            on,
            START_LINES +
                line(0, { event: "start", issue: 64, stage: "plan" }) +
                line(0, { event: "end", issue: 64, stage: "plan", slices }) +
                line(1, { event: "end", issue: 64, stage: "delivery", result: "next slice", pr }) +
                line(1, { event: "start", issue: 64, stage: "delivery" }) +
                line(1, { event: "start", issue: 64, stage: "implement" }),
        );
        await $.session.start(DESKTOP);
        await clock.advance(POLL);
        const panel = await $.ui.mount({ ...WIDE_PANEL, surface });
        for (const text of ["Slices", "1 of 2 merged", "1. Store", "2. Show"]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        await panel.unmount();
    });
}

test("a chosen stage is the only one in the history", async ($, on) => {
    const end = line(9, { event: "end", issue: 64, stage: "delivery", result: "merged" });
    const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE + end);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    const hasText = async (text: string) => Boolean(await panel.find({ type: "Text", text }));
    await panel.press({ key: "all-merged" });
    await panel.press({ key: "issue-64" });
    expect(await hasText("skipped")).toBe(true);
    expect(await hasText("19:01 – 19:09")).toBe(true);

    await panel.press({ key: "stage-plan" });
    expect(await hasText("19:01 – 19:09")).toBe(false);
    expect(await hasText("Plan has not run for this issue.")).toBe(true);
    await panel.press({ key: "all-stages" });
    expect(await hasText("19:01 – 19:09")).toBe(true);
    await panel.unmount();
});

test("an issue that waits can be taken up again, without losing a draft", async ($, on) => {
    const end = line(9, { event: "end", issue: 64, stage: "delivery", result: "waiting" });
    const { session, clock } = mockSession(on, START_LINES + IMPLEMENT_LINE + end);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    await panel.press({ key: "continue-64" });
    expect(session.typed).toBe("/factory:deliver 64");

    session.typed = "";
    await panel.press({ key: "needs-you" });
    expect(await panel.find({ type: "Text", text: "History" })).toBeDefined();
    await panel.press({ key: "continue-64" });
    expect(session.typed).toBe("/factory:deliver 64");

    await panel.press({ key: "overview" });
    await panel.press({ key: "add" });
    expect(session.typed).toBe("/factory:deliver ");
    for (const typed of ["my own words", "/factory:deliver 70-85"]) {
        session.typed = typed;
        await panel.press({ key: "add" });
        expect(session.typed).toBe(typed);
    }
    expect(session.toasts).toHaveLength(2);
    await panel.unmount();
});

test("a long queue shows all of its issues", async ($, on) => {
    const issues = Array.from({ length: 30 }, (_, index) => issue(index + 1));
    const { clock } = mockSession(on, line(0, { event: "queue", isEnded: false, issues }));
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    for (const { number, title } of issues) {
        expect(await panel.find({ type: "Text", text: `#${number} ${title}` })).toBeDefined();
    }
    await panel.unmount();
});

test("the issue at work comes before the ones that wait, and opening the panel leads back to it", async ($, on) => {
    const deliver = (minute: number, number: number, result: string) =>
        line(minute, { event: "start", issue: number, stage: "delivery" }) +
        line(minute + 1, { event: "end", issue: number, stage: "delivery", result });
    const issues = Array.from({ length: 9 }, (_, index) => issue(index + 1));
    const log =
        line(0, { event: "queue", isEnded: false, issues }) +
        deliver(1, 2, "merged") +
        deliver(3, 1, "merged") +
        [3, 4, 5].map((number) => deliver(number * 2, number, "waiting")).join("") +
        line(18, { event: "start", issue: 6, stage: "delivery" });
    const { clock } = mockSession(on, log);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "terminal" });
    const listNames = async () =>
        (await panel.findAll({ type: "Text" }))
            .map(({ text }) => text)
            .filter((text) => /^#\d+ Title \d+$/.test(text));
    const name = (number: number) => `#${number} Title ${number}`;
    expect(await listNames()).toEqual([6, 3, 4, 5, 7, 8, 9].map(name));

    await panel.press({ key: "all-merged" });
    expect(await listNames()).toEqual([1, 2].map(name));

    await $.command.run({
        command: "factory-progress",
        args: "",
        origin: { kind: "composer" },
        presentation: { isFullscreen: false, columns: 80 },
    });
    expect(await listNames()).toEqual([6, 3, 4, 5, 7, 8, 9].map(name));
    await panel.unmount();
});

for (const surface of ["desktop", "terminal"] as const) {
    test(`a stage that runs again says why (${surface})`, async ($, on) => {
        const { session, clock } = mockSession(
            on,
            START_LINES +
                line(0, { event: "start", issue: 64, stage: "implement" }) +
                line(1, { event: "start", issue: 64, stage: "plan" }) +
                line(1, { event: "end", issue: 64, stage: "plan", result: "changes" }) +
                line(1, { event: "start", issue: 64, stage: "implement" }),
        );
        session.lastActive = START + MINUTE;
        await $.session.start(DESKTOP);
        await clock.advance(POLL);
        const panel = await $.ui.mount({ ...WIDE_PANEL, surface });
        const text = 'Why round 2: Plan ended with "changes"';
        expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        await panel.unmount();
    });
}

test("a run with more issues than columns still shows its progress", async ($, on) => {
    const issues = Array.from({ length: 60 }, (_, index) => issue(index + 1));
    const { clock } = mockSession(on, line(0, { event: "queue", isEnded: false, issues }));
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "terminal" });
    const pieces = (await panel.findAll({ type: "Box" })).filter(({ key }) =>
        key?.startsWith("segment-"),
    );
    expect(pieces).toHaveLength(1);
    await panel.unmount();
});

test("the history shows every round without pages", async ($, on) => {
    const ROUNDS = 12;
    const rounds = Array.from(
        { length: ROUNDS },
        (_, index) =>
            line(index * 2 + 1, { event: "start", issue: 64, stage: "implement" }) +
            line(index * 2 + 2, { event: "end", issue: 64, stage: "implement", result: "pushed" }),
    );
    const { clock } = mockSession(on, START_LINES + rounds.join(""));
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...WIDE_PANEL, surface: "desktop" });
    const drawn = (await panel.findAll({ type: "Box" })).filter(({ key }) =>
        key?.startsWith("round-implement-"),
    );
    expect(drawn).toHaveLength(ROUNDS);
    await panel.unmount();
});

test("the small form shows the run at a glance", async ($, on) => {
    const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const props = { ...PANEL.props, placement: "widget" } as const;
    const panel = await $.ui.mount({ ...PANEL, props, surface: "desktop" });
    expect((await panel.find({ type: "Text" }))?.text).toBe("0 of 2 merged");
    expect(await panel.find({ type: "Button" })).toBeUndefined();
    await panel.unmount();
});

test("the tokens of a turn go to the logbook under the worker that they belong to", async ($, on) => {
    const { session } = mockSession(on, START_LINES + IMPLEMENT_LINE);
    session.agents = [
        { id: "a2", type: "factory:implementer", status: "running" },
        { id: "a3", type: "Explore", status: "running", parentId: "a2" },
        { id: "b1", type: "Explore", status: "running" },
    ] as never;
    const recorded: unknown[] = [];
    on("process.run", (_, e) => {
        recorded.push(JSON.parse(e.init?.stdin ?? ""));
        return { value: { exitCode: 0, stdout: "", stderr: "" } } as never;
    });
    on("turn.complete", () => ({ text: "" }));
    const usage = {
        model: "claude-opus-5-6",
        input_tokens: 1,
        output_tokens: 2,
        cache_read_input_tokens: 3,
        cache_creation_input_tokens: 4,
    };
    const turn = { turnId: "t", reason: "answer", answer: "", durationMs: 0, isAborted: false };
    const end = (rest: object) => $.turn.complete({ ...turn, ...rest } as never);
    await end({ agentId: "a3", usage });
    // Nothing was counted, it isn't the factory's, or it is the session itself.
    await end({ agentId: "a2" });
    await end({ agentId: "b1", usage });
    await end({ usage });
    expect(recorded).toEqual([
        {
            hook_event_name: "turn.complete",
            session_id: SESSION,
            transcript_path: TRANSCRIPT,
            agent_id: "a2",
            agent_type: "factory:implementer",
            usage,
        },
    ]);
});

test("the command opens the panel, also without a run", async ($, on) => {
    const { session } = mockSession(on, "");
    await $.session.start(DESKTOP);
    const { text } = await $.command.run({
        command: "factory-progress",
        args: "",
        origin: { kind: "composer" },
        presentation: { isFullscreen: false, columns: 80 },
    });
    expect(text).toBe("Opened the panel.");
    expect(session.openedPanels).toEqual(["factory-progress"]);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    expect((await panel.find({ type: "Text" }))?.text).toBe("No run in this session.");
    await panel.unmount();
});
