// Draws the row and the panel of the mod without a session: `bun run test:mod`.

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

const ROW = { plugin: "factory", component: "AbovePrompt", props: { hasSurvey: false } } as const;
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

test("the row and the panel follow the logbook", async ($, on) => {
    const files: Record<string, string> = {
        [LOG]:
            line(0, { event: "queue", isEnded: false, issues: [issue(64), issue(65)] }) +
            line(0, { event: "start", issue: 64, stage: "delivery" }),
    };
    let agents = [{ id: "a1", type: "factory:orchestrator", status: "running" }];
    const folders: Record<string, string> = { runs: "owner", owner: "repo" };

    const clock = mock.clock(on, { now: START + MINUTE });
    mock.store(on);
    mock.env(on, { HOME });
    on("session.start", (_, e) => ({ cwd: e.cwd }));
    on("session.id", () => ({ value: SESSION }));
    on("session.info", () => ({ value: { state: { status: "idle" } } }) as never);
    on("agent.list", () => ({ value: agents }) as never);
    on("ui.open", () => ({ value: { isPlaced: true } }));
    on("fs.exists", (_, e) => ({ value: e.path in files || e.path.endsWith("/runs") }));
    on("fs.stat", () => ({ value: { mtimeMs: 1, size: 1, kind: "file" } }) as never);
    on("fs.list", (_, e) => {
        const name = folders[e.path.split("/").at(-1) ?? ""];
        return { value: name ? [{ name, kind: "dir" }] : [] } as never;
    });
    on("fs.read", (_, e) => ({
        value: e.path.endsWith("factory.yaml") ? BLUEPRINT : (files[e.path] ?? ""),
    }));
    on("ui.render", (engine, e) => {
        const { Text } = engine.ui.resolve(e);
        return <Text>engine</Text>;
    });

    await $.session.start({ cwd: "/", surface: "desktop", isInteractive: true });
    const row = await $.ui.mount({ ...ROW, surface: "desktop" });
    expect((await row.find({ type: "Text" }))?.text).toBe("engine");

    files[LOG] += line(1, { event: "start", issue: 64, stage: "implement" });
    await clock.advance(POLL);
    expect((await row.find({ type: "Text" }))?.text).toBe(
        "Factory: #64 Implement, less than 1 min · 1 queued",
    );

    const panel = await $.ui.mount({ ...PANEL, surface: "desktop" });
    for (const text of ["Title 64", "– Plan (skipped)", "● Implement", "Queued"]) {
        expect((await panel.find({ type: "Text", text }))?.text).toBe(text);
    }

    agents = [];
    await clock.advance(MINUTE);
    expect((await row.find({ type: "Text" }))?.text).toBe(
        "Factory: Paused · #64 Implement · 1 queued",
    );
    await row.press({ key: "hide" });
    expect((await row.find({ type: "Text" }))?.text).toBe("engine");
    await row.unmount();
    await panel.unmount();
});
