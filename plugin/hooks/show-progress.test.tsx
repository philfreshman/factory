// Draws the row and the panel of the mod without a session: `bun run test:mod`.

import type { On } from "claude-code";
import { expect, mock, test } from "claude-code/testing";

const HOME = "/home/me";
const SESSION = "s1";
const LOG = `${HOME}/.claude/factory/runs/owner/repo/${SESSION}.jsonl`;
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
    props: { ...PANEL.props, bodyColumns: 140, placement: "full" },
} as const;

/** A session with a logbook that the test can add to, and agents that it can end. */
function mockSession(on: On, log: string) {
    const session = {
        log,
        agents: [{ id: "a1", type: "factory:orchestrator", status: "running" }],
        openedPanels: [] as { id: string; placement?: string }[],
        typed: "",
        toasts: [] as string[],
    };
    const folders: Record<string, string> = { runs: "owner", owner: "repo" };
    const clock = mock.clock(on, { now: START + MINUTE });
    mock.store(on);
    mock.env(on, { HOME });
    on("session.start", (_, e) => ({ cwd: e.cwd }));
    on("session.id", () => ({ value: SESSION }));
    on("session.info", () => ({ value: { state: { status: "idle" } } }) as never);
    on("agent.list", () => ({ value: session.agents }) as never);
    on("command.register", (_, e) => ({ value: { command: e.name } }));
    on("ui.open", (_, e) => {
        session.openedPanels.push({ id: e.id, placement: e.placement });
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
    on("fs.stat", () => ({ value: { mtimeMs: 1, size: 1, kind: "file" } }) as never);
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
            "0 of 2 done",
            "Running",
            "#64 Title 64",
            "LOGBOOK",
            "Implement started",
        ]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        await panel.press({ key: "tab-queue" });
        for (const text of ["NOW", "#64 Title 64", "NEXT", "#65 Title 65"]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        expect(await panel.find({ type: "Text", text: "DONE" })).toBeUndefined();

        session.agents = [];
        await clock.advance(MINUTE);
        expect((await panel.find({ type: "Text", text: "Paused" }))?.text).toBe("Paused");
        await panel.unmount();
    });
}

test("the blueprint of an issue follows the logbook", async ($, on) => {
    const { session, clock } = mockSession(on, START_LINES);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    const readAlt = async () => (await panel.find({ type: "Svg" }))?.props.alt;
    expect(await readAlt()).toBeUndefined();
    await panel.press({ key: "look-blueprint" });
    expect(await panel.find({ type: "Text", text: "LOGBOOK" })).toBeUndefined();
    expect(await readAlt()).toContain(
        "Stages of #64. running: Delivery (1 min). not reached: Plan",
    );

    session.log += IMPLEMENT_LINE;
    await clock.advance(POLL);
    expect(await readAlt()).toContain("running: Delivery (1 min), Implement (<1 min)");
    expect(await readAlt()).toContain("skipped: Plan");

    await panel.press({ key: "look-timeline" });
    expect(await readAlt()).toBeUndefined();
    expect((await panel.find({ type: "Text", text: "LOGBOOK" }))?.text).toBe("LOGBOOK");
    await panel.unmount();
});

test("an issue that is done keeps its blueprint, and a queued one has none of its own", async ($, on) => {
    const end = line(9, { event: "end", issue: 64, stage: "delivery", result: "merged" });
    const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE + end);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...WIDE_PANEL, surface: "desktop" });
    const readAlt = async () => (await panel.find({ type: "Svg" }))?.props.alt;
    await panel.press({ key: "look-blueprint" });
    await panel.press({ key: "issue-64" });
    expect(await readAlt()).toContain("Implement (8 min)");
    await panel.press({ key: "issue-65" });
    expect(await readAlt()).toContain("Stages of the run");
    await panel.unmount();
});

for (const surface of ["terminal", "vscode", "mobile"] as const) {
    test(`offers no blueprint where it can't be drawn (${surface})`, async ($, on) => {
        const { clock } = mockSession(on, START_LINES);
        await $.session.start(DESKTOP);
        await clock.advance(POLL);
        const panel = await $.ui.mount({ ...PANEL, surface });
        expect(await panel.find({ key: "look-blueprint" })).toBeUndefined();
        expect((await panel.find({ type: "Text", text: "LOGBOOK" }))?.text).toBe("LOGBOOK");
        await panel.unmount();
    });
}

for (const surface of ["desktop", "terminal", "vscode", "mobile"] as const) {
    test(`a wide panel shows the queue beside the issue (${surface})`, async ($, on) => {
        const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE);
        await $.session.start(DESKTOP);
        await clock.advance(POLL);
        const panel = await $.ui.mount({ ...WIDE_PANEL, surface });
        for (const text of ["NOW", "NEXT", "LOGBOOK", "Implement started"]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        await panel.unmount();
    });
}

test("a stage chosen in the lanes is the only one in the logbook", async ($, on) => {
    const end = line(9, { event: "end", issue: 64, stage: "delivery", result: "merged" });
    const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE + end);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    const hasText = async (text: string) => Boolean(await panel.find({ type: "Text", text }));
    await panel.press({ key: "tab-queue" });
    await panel.press({ key: "issue-64" });
    expect(await hasText("skipped")).toBe(true);
    expect(await hasText("Implement finished")).toBe(true);

    await panel.press({ key: "stage-plan" });
    expect(await hasText("Implement finished")).toBe(false);
    expect(await hasText("Plan has not run for this issue.")).toBe(true);
    await panel.press({ key: "all-stages" });
    expect(await hasText("Implement finished")).toBe(true);
    await panel.unmount();
});

test("an issue that waits can be taken up again, without losing a draft", async ($, on) => {
    const end = line(9, { event: "end", issue: 64, stage: "delivery", result: "waiting" });
    const { session, clock } = mockSession(on, START_LINES + IMPLEMENT_LINE + end);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    await panel.press({ key: "needs-you" });
    expect((await panel.find({ type: "Text", text: "NEEDS YOU" }))?.text).toBe("NEEDS YOU");
    expect(await panel.find({ type: "Text", text: "NEXT" })).toBeUndefined();

    await panel.press({ key: "issue-64" });
    await panel.press({ key: "continue" });
    expect(session.typed).toBe("/factory:deliver 64");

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

test("a long queue has pages", async ($, on) => {
    const issues = Array.from({ length: 30 }, (_, index) => issue(index + 1));
    const { clock } = mockSession(on, line(0, { event: "queue", isEnded: false, issues }));
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    await panel.press({ key: "tab-queue" });
    expect(await panel.find({ type: "Text", text: "#1 Title 1" })).toBeDefined();
    await panel.press({ key: "queuePage-more" });
    expect(await panel.find({ type: "Text", text: "#1 Title 1" })).toBeUndefined();
    await panel.press({ key: "queuePage-back" });
    expect(await panel.find({ type: "Text", text: "#1 Title 1" })).toBeDefined();
    await panel.unmount();
});

test("the panel takes the whole window and goes back", async ($, on) => {
    const { session, clock } = mockSession(on, START_LINES);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const docked = await $.ui.mount({ ...PANEL, surface: "desktop" });
    await docked.press({ key: "size" });
    await docked.unmount();
    const full = await $.ui.mount({ ...WIDE_PANEL, surface: "desktop" });
    await full.press({ key: "size" });
    await full.unmount();
    expect(session.openedPanels.map(({ placement }) => placement)).toEqual(["full", undefined]);
});

test("the small form shows the run at a glance", async ($, on) => {
    const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const props = { ...PANEL.props, placement: "widget" } as const;
    const panel = await $.ui.mount({ ...PANEL, props, surface: "desktop" });
    expect((await panel.find({ type: "Text" }))?.text).toBe("0 of 2 done");
    expect(await panel.find({ type: "Button" })).toBeUndefined();
    await panel.unmount();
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
    expect(session.openedPanels).toEqual([{ id: "factory-progress", placement: undefined }]);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    expect((await panel.find({ type: "Text" }))?.text).toBe("No run in this session.");
    expect((await panel.find({ type: "Svg" }))?.props.alt).toBe("Stages of the run");
    await panel.unmount();
});
