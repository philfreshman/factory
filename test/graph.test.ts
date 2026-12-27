// @vitest-environment happy-dom
import { describe, expect, test } from "vitest";
import { GRAPH_LAYOUT } from "../plugin/hooks/graph-layout.mjs";
import { drawGraph } from "../plugin/hooks/graph.mjs";
import type { Graph, Step } from "../plugin/types/index.d.ts";

/** Claude Code shows the text for screen readers in place of a longer drawing. */
const MAX_LENGTH = 131_072;

const step = (id: string, state: Step["state"], rest: Partial<Step> = {}): Step => ({
    id,
    name: GRAPH_LAYOUT.stages.find((stage) => stage.id === id)?.name ?? id,
    state,
    rounds: 1,
    ...rest,
});
const GRAPH: Graph = {
    steps: [
        step("delivery", "running", { time: "20 min" }),
        step("triage", "finished", { time: "2 min", result: "implement" }),
        step("plan", "skipped", { rounds: 0 }),
        step("implement", "running", { time: "14 min", rounds: 2 }),
        step("land", "ahead", { rounds: 0 }),
    ],
    taken: { "triage->implement": 1, "review->implement": 1 },
};

function parse(source: string): Element {
    const { documentElement } = new DOMParser().parseFromString(source, "image/svg+xml");
    expect(documentElement.querySelector("parsererror")).toBeNull();
    return documentElement;
}

function textsOf(graph: Graph, issue?: number): (string | null)[] {
    const svg = parse(drawGraph(GRAPH_LAYOUT, graph, issue).source);
    return [...svg.querySelectorAll("text")].map(({ textContent }) => textContent);
}

describe("the drawing", () => {
    test("is an SVG with every stage by its name, that Claude Code accepts", () => {
        const { source } = drawGraph(GRAPH_LAYOUT, GRAPH);
        expect(source.length).toBeLessThan(MAX_LENGTH);
        expect(source).not.toMatch(/<(?:script|image|a|foreignObject)\b|@import|undefined|NaN/);
        expect(textsOf(GRAPH)).toEqual(
            expect.arrayContaining(GRAPH_LAYOUT.stages.map(({ name }) => name)),
        );
    });

    test("names the issue, and shows the rounds and the time of a stage", () => {
        const texts = textsOf(GRAPH, 64);
        expect(texts).toContain("Delivery of #64");
        expect(texts).toContain("2× · 14 min");
        expect(texts).toContain("2 min");
    });

    test("says how often a loop was taken, or else how often it may be", () => {
        const texts = textsOf(GRAPH);
        expect(texts).toContain("1 of 3");
        expect(texts.filter((text) => text === "max 2")).toHaveLength(2);
    });

    test.each([
        ["running", "ahead"],
        ["running", "waiting"],
        ["waiting", "paused"],
        ["finished", "skipped"],
        ["skipped", "ahead"],
    ] as const)("tells %s from %s by more than the color", (one, other) => {
        const draw = (state: Step["state"]) =>
            drawGraph(GRAPH_LAYOUT, { steps: [step("plan", state)], taken: {} }).source.replaceAll(
                /#[\da-f]{6}/g,
                "",
            );
        expect(draw(one)).not.toBe(draw(other));
    });

    test("pulses only where somebody is at work", () => {
        const pulsesOf = (state: Step["state"]) =>
            parse(
                drawGraph(GRAPH_LAYOUT, { steps: [step("plan", state)], taken: {} }).source,
            ).querySelectorAll(".pulse").length;
        expect([pulsesOf("running"), pulsesOf("waiting"), pulsesOf("finished")]).toEqual([1, 0, 0]);
    });

    test("escapes a name", () => {
        const [stage] = GRAPH_LAYOUT.stages;
        const stages = stage ? [{ ...stage, name: "A <b> & c" }] : [];
        const { source } = drawGraph({ ...GRAPH_LAYOUT, stages }, { steps: [], taken: {} });
        expect(parse(source).querySelector("text")?.textContent).toBe("A <b> & c");
    });
});

test("the words for a screen reader start with where the run is", () => {
    expect(drawGraph(GRAPH_LAYOUT, GRAPH, 64).alt).toBe(
        "Stages of #64. running: Delivery (20 min), Implement (2 rounds, 14 min). finished: Triage (implement, 2 min). skipped: Plan. not reached: Land",
    );
});
