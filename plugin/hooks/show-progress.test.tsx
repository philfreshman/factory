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
        scroll: { offset: 0, bodyRows: 20 },
        view: {},
    },
} as const;

/** A session with a logbook that the test can add to, and agents that it can end. */
function mockSession(on: On, log: string) {
    const session = {
        log,
        agents: [{ id: "a1", type: "factory:orchestrator", status: "running" }],
        openedPanels: [] as string[],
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
        session.openedPanels.push(e.id);
        return { value: { isPlaced: true } };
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
        for (const text of ["0 of 2 done", "NOW", "#64 Title 64", "Implement", "NEXT"]) {
            expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
        }
        expect(await panel.find({ type: "Text", text: "DONE" })).toBeUndefined();

        session.agents = [];
        await clock.advance(MINUTE);
        expect((await panel.find({ type: "Text", text: "Paused" }))?.text).toBe("Paused");
        const svg = await panel.find({ type: "Svg" });
        expect(svg !== undefined).toBe(surface === "desktop");
        await panel.unmount();
    });
}

test("the graph follows the logbook", async ($, on) => {
    const { session, clock } = mockSession(on, START_LINES);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    const readAlt = async () => (await panel.find({ type: "Svg" }))?.props.alt;
    expect(await readAlt()).toContain(
        "Stages of #64. running: Delivery (1 min). not reached: Plan",
    );

    session.log += IMPLEMENT_LINE;
    await clock.advance(POLL);
    expect(await readAlt()).toContain("running: Delivery (1 min), Implement (<1 min)");
    expect(await readAlt()).toContain("skipped: Plan");
    await panel.unmount();
});

test("an issue that is done unfolds its graph", async ($, on) => {
    const end = line(9, { event: "end", issue: 64, stage: "delivery", result: "merged" });
    const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE + end);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    const readAlts = async () =>
        (await panel.findAll({ type: "Svg" })).map(({ props }) => String(props.alt));
    const ofIssue = (alt: string) => alt.startsWith("Stages of #64");
    expect((await readAlts()).some(ofIssue)).toBe(false);

    await panel.press({ key: "toggle-64" });
    expect((await readAlts()).find(ofIssue)).toContain("Implement (8 min)");

    await panel.press({ key: "toggle-64" });
    expect((await readAlts()).some(ofIssue)).toBe(false);
    await panel.unmount();
});

test("an issue that is done unfolds a list in the terminal", async ($, on) => {
    const end = line(9, { event: "end", issue: 64, stage: "delivery", result: "merged" });
    const { clock } = mockSession(on, START_LINES + IMPLEMENT_LINE + end);
    await $.session.start(DESKTOP);
    await clock.advance(POLL);
    const panel = await $.ui.mount({ ...PANEL, surface: "terminal" });
    expect((await panel.find({ type: "Text", text: "1 of 2 done" }))?.text).toBe("1 of 2 done");
    expect(await panel.find({ type: "Text", text: "Plan" })).toBeUndefined();

    await panel.press({ key: "toggle-64" });
    expect((await panel.find({ type: "Text", text: "Plan" }))?.text).toBe("Plan");
    expect((await panel.find({ type: "Text", text: "skipped" }))?.text).toBe("skipped");
    expect((await panel.find({ type: "Text", text: "8 min" }))?.text).toBe("8 min");

    await panel.press({ key: "toggle-64" });
    expect(await panel.find({ type: "Text", text: "Plan" })).toBeUndefined();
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
    expect(session.openedPanels).toEqual(["factory-progress"]);
    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    expect((await panel.find({ type: "Text" }))?.text).toBe("No run in this session.");
    expect((await panel.find({ type: "Svg" }))?.props.alt).toBe("Stages of the run");
    await panel.unmount();
});
