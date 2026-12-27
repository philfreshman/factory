import { fileURLToPath } from "node:url";
import { describe, expect, it, test } from "vitest";
import { loadFactory } from "../model/load-factory.ts";
import { checksFor, FOR_WORKER } from "../plugin/hooks/jev-report.mjs";
import {
    createDataFolder,
    jevEnvironment,
    readLog,
    runHook,
    startJev,
    startServer,
} from "./run-hook";

const handback = (message: string, agent = "factory:reviewer", id = "a1") => ({
    agent_id: id,
    agent_type: agent,
    transcript_path: "/t.jsonl",
    tool_name: "SubagentHandback",
    tool_input: { message },
});

const GOOD = "**Verdict:** `approved`. `bun run test`: 256 passed.";
const BAD = "**Verdict:** `changes`. It looks wrong.";

/** Jev finds nothing good in the bad report. */
const startStrictJev = () => startJev((_id, { state }) => (state === BAD ? 0.05 : 0.95));

describe("the questions", () => {
    test.each([
        ["factory:triage", ["evidence", "reason"]],
        ["factory:planner", ["evidence", "proof"]],
        ["factory:implementer", ["evidence", "checks"]],
        ["factory:orchestrator", []],
        ["other:reviewer", []],
        ["constructor", []],
        [undefined, []],
    ])("for %s", (agent, ids) => {
        expect(Object.keys(checksFor(agent, GOOD))).toEqual(ids);
    });

    it("ask for the failure of each finding only if the review wants changes", () => {
        expect(Object.keys(checksFor("factory:reviewer", GOOD))).toEqual(["evidence", "support"]);
        expect(Object.keys(checksFor("factory:reviewer", BAD))).toEqual([
            "evidence",
            "failure",
            "support",
        ]);
    });
});

describe("the factory", async () => {
    const { stages, definitions } = await loadFactory(
        fileURLToPath(new URL("..", import.meta.url)),
    );

    it("has the checks for the workers that the blueprint names with Jev", () => {
        const workers = stages
            .filter(({ jev, worker }) => jev && worker?.startsWith("agent:"))
            .map(({ worker }) => worker?.replace("agent:", ""));
        expect(new Set(workers)).toEqual(new Set(Object.keys(FOR_WORKER)));
    });

    it("has a reviewer whose verdict the checks recognize", () => {
        const reviewer = definitions.find(({ id }) => id === "agent:reviewer");
        const verdict = /^- (\*\*Verdict:\*\* )`approved` or (`changes`)/m.exec(
            reviewer?.body ?? "",
        );
        const report = `${verdict?.[1]}${verdict?.[2]}`;
        expect(checksFor("factory:reviewer", report)).toHaveProperty("failure");
    });
});

describe("turned on", () => {
    it("sends a bad report back once, and checks a later one of the same agent again", async () => {
        const jev = await startStrictJev();
        const environment = jevEnvironment(jev.address, await createDataFolder());
        const send = () => runHook("jev-report", handback(BAD), environment);
        expect(await send()).toEqual({
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: expect.stringMatching(
                /what goes wrong[^]*reports\.md[^]*Not verified[^]*Never invent/,
            ),
        });
        expect(await send()).toBeUndefined();
        expect(jev.requests).toHaveLength(1);
        expect(await send()).toMatchObject({ permissionDecision: "deny" });
    });

    it("keeps the agents apart", async () => {
        const jev = await startStrictJev();
        const environment = jevEnvironment(jev.address, await createDataFolder());
        for (const id of ["a1", "a2"]) {
            const answer = await runHook("jev-report", handback(BAD, undefined, id), environment);
            expect(answer).toMatchObject({ permissionDecision: "deny" });
        }
    });

    it("lets a good report through", async () => {
        const jev = await startStrictJev();
        const folder = await createDataFolder();
        const environment = jevEnvironment(jev.address, folder);
        expect(await runHook("jev-report", handback(GOOD), environment)).toBeUndefined();
        expect(await readLog(folder)).toMatchObject([{ action: "let through" }]);
    });

    it("lets everything through if Jev doesn't answer", async () => {
        const address = await startServer((_request, response) => response.writeHead(500).end());
        const folder = await createDataFolder();
        const environment = jevEnvironment(address, folder);
        expect(await runHook("jev-report", handback(BAD), environment)).toBeUndefined();
        expect(await readLog(folder)).toMatchObject([{ action: "no answer" }]);
    });

    it("lets a report through if it can't remember that it sent it back", async () => {
        const jev = await startStrictJev();
        const environment = jevEnvironment(jev.address, "/dev/null/nowhere");
        expect(await runHook("jev-report", handback(BAD), environment)).toBeUndefined();
    });
});

it("only writes down what it would have done in the mode `log`", async () => {
    const jev = await startStrictJev();
    const folder = await createDataFolder();
    const environment = jevEnvironment(jev.address, folder, "log");
    expect(await runHook("jev-report", handback(BAD), environment)).toBeUndefined();
    expect(await runHook("jev-report", handback(BAD), environment)).toBeUndefined();
    const line = { check: "report", mode: "log", action: "send back" };
    expect(await readLog(folder)).toMatchObject([line, line]);
});

it("asks nothing about other agents, or while Jev is off", async () => {
    const jev = await startStrictJev();
    const environment = jevEnvironment(jev.address, await createDataFolder());
    await runHook("jev-report", handback(BAD, "general-purpose"), environment);
    await runHook("jev-report", handback(BAD), { ...environment, FACTORY_JEV: "" });
    expect(jev.requests).toEqual([]);
});
