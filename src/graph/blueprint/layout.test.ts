import { describe, expect, it } from "vitest";
import { fixture } from "../../../model/fixture";
import type { Factory } from "../../types";
import {
    createFactory,
    createStage,
    createTransition,
    overlaps,
    pairsOf,
    partsOf,
    touches,
} from "../testing";
import { type BlueprintLayout, layoutBlueprint } from "./layout";
import { GROUP_BOTTOM_PADDING, GROUP_FOOTER_HEIGHT } from "./sizes";

const nested = (parent: string, ids: string[]) => ids.map((id) => createStage(id, { parent }));

/** Built like the blueprint of this repository. */
const delivery = createFactory({
    coordinator: "skill:deliver",
    stages: [
        createStage("start", { kind: "start", integrations: ["claude-code", "github"] }),
        createStage("delivery", { kind: "group" }),
        ...nested("delivery", ["in", "triage", "plan", "implement", "review", "out"]),
        createStage("recap"),
        createStage("end", { kind: "end", integrations: ["github"] }),
    ],
    transitions: [
        createTransition("start->delivery"),
        createTransition("in->triage"),
        createTransition("in->implement"),
        createTransition("triage->plan"),
        createTransition("triage->implement"),
        createTransition("triage->out"),
        createTransition("plan->implement", { gate: "The plan is good." }),
        createTransition("implement->review"),
        createTransition("review->implement", { limit: 3 }),
        createTransition("implement->out"),
        createTransition("review->out"),
        createTransition("delivery->recap"),
        createTransition("recap->end"),
    ],
});

const twoGroups = createFactory({
    stages: [
        createStage("start", { kind: "start" }),
        createStage("one", { kind: "group" }),
        ...nested("one", ["a", "b", "c", "d", "e", "f"]),
        createStage("two", { kind: "group" }),
        ...nested("two", ["g", "h", "i"]),
        createStage("end", { kind: "end" }),
    ],
    transitions: [
        createTransition("start->one"),
        createTransition("start->two"),
        createTransition("one->two"),
        createTransition("two->one", { limit: 2 }),
        createTransition("two->end"),
        createTransition("a->b"),
        createTransition("a->c"),
        createTransition("b->d", { limit: 5 }),
        createTransition("b->e"),
        createTransition("c->f", { gate: "Really?" }),
        createTransition("f->a", { gate: "Again?", limit: 12 }),
        createTransition("g->i"),
        createTransition("i->g", { limit: 3 }),
        createTransition("g->h"),
        createTransition("h->g"),
        createTransition("h->h"),
    ],
});

const factories: [string, Factory][] = [
    ["the sample", fixture],
    ["a delivery with side lanes", delivery],
    ["two groups with more stages", twoGroups],
];

function rectOf(layout: BlueprintLayout, id: string) {
    const placed = layout.stages.find(({ stage }) => stage.id === id);
    if (!placed) throw new Error(`No stage ${id}`);
    return placed.rect;
}

function pointsOf(layout: BlueprintLayout, id: string) {
    const placed = layout.transitions.find(({ transition }) => transition.id === id);
    if (!placed) throw new Error(`No transition ${id}`);
    return placed.points;
}

const xsOf = (layout: BlueprintLayout, id: string) => pointsOf(layout, id).map(({ x }) => x);

describe.each(factories)("layout of %s", (_, factory) => {
    const layout = layoutBlueprint(factory);
    const lines = layout.transitions.map(({ points }) => partsOf(points));
    const labels = layout.transitions.flatMap(({ label }) => (label ? [label] : []));

    it("places every stage and draws every transition once", () => {
        expect(layout.stages.map(({ stage }) => stage.id)).toEqual(
            factory.stages.map(({ id }) => id),
        );
        expect(layout.transitions.map(({ transition }) => transition.id).toSorted()).toEqual(
            factory.transitions.map(({ id }) => id).toSorted(),
        );
    });

    it("keeps the cards of a column apart", () => {
        for (const [a, b] of pairsOf(layout.stages)) {
            if (a.stage.parent === b.stage.parent) expect(overlaps(a.rect, b.rect)).toBe(false);
        }
    });

    it("keeps nested stages, their lines and their labels inside the group", () => {
        for (const { stage, rect } of layout.stages) {
            if (stage.parent) expect(rect).toSatisfy(isInside(rectOf(layout, stage.parent)));
        }
        for (const { transition, points, label, depth } of layout.transitions) {
            const parent = factory.stages.find(({ id }) => id === transition.from)?.parent;
            if (depth === 0 || !parent) continue;
            const parts = [...partsOf(points), ...(label ? [label] : [])];
            for (const part of parts) expect(part).toSatisfy(isInside(rectOf(layout, parent)));
        }
    });

    it("draws no line or label over a card beside it", () => {
        for (const { points, label, depth } of layout.transitions) {
            for (const { rect } of layout.stages.filter((placed) => placed.depth === depth)) {
                expect(partsOf(points).some((part) => overlaps(part, rect))).toBe(false);
                expect(label && overlaps(label, rect)).toBeFalsy();
            }
        }
    });

    it("lets no two lines touch or cross", () => {
        for (const [a, b] of pairsOf(lines)) {
            expect(a.some((part) => b.some((other) => touches(part, other)))).toBe(false);
        }
    });

    it("covers no line or label with the label of another transition", () => {
        for (const [a, b] of pairsOf(labels)) expect(overlaps(a, b)).toBe(false);
        for (const { label } of layout.transitions) {
            if (!label) continue;
            const under = layout.transitions.filter(({ points }) =>
                partsOf(points).some((part) => touches(part, label)),
            );
            expect(under).toHaveLength(1);
        }
    });

    it("draws nothing over the icons of integrations", () => {
        for (const { rect } of layout.integrations) {
            expect(lines.flat().some((part) => overlaps(part, rect))).toBe(false);
        }
    });
});

function isInside(outer: { x: number; y: number; width: number; height: number }) {
    return (inner: typeof outer) =>
        inner.x >= outer.x &&
        inner.y >= outer.y &&
        inner.x + inner.width <= outer.x + outer.width &&
        inner.y + inner.height <= outer.y + outer.height;
}

describe("arrows", () => {
    const layout = layoutBlueprint(delivery);

    it("are straight and in the middle between neighbors", () => {
        expect(xsOf(layout, "triage->plan")).toEqual([0, 0]);
        expect(xsOf(layout, "start->delivery")).toEqual([0, 0]);
    });

    it("run parallel when there is one in each direction", () => {
        const [down] = xsOf(layout, "implement->review");
        const [up] = xsOf(layout, "review->implement");
        expect(new Set(xsOf(layout, "implement->review")).size).toBe(1);
        expect(new Set(xsOf(layout, "review->implement")).size).toBe(1);
        expect(down).not.toBe(up);
    });

    it("go around the cards between two stages, at both sides if they would cross", () => {
        const outer = rectOf(layout, "triage").width / 2;
        expect(Math.max(...xsOf(layout, "in->implement"))).toBeGreaterThan(outer);
        expect(Math.min(...xsOf(layout, "triage->out"))).toBeLessThan(-outer);
    });

    it("start at the group when they leave it", () => {
        const factory = createFactory({
            stages: [
                createStage("group", { kind: "group" }),
                ...nested("group", ["a", "b"]),
                createStage("end"),
            ],
            transitions: [createTransition("a->end")],
        });
        const placed = layoutBlueprint(factory);
        const group = rectOf(placed, "group");
        expect(pointsOf(placed, "a->end")[0]).toEqual({ x: 0, y: group.y + group.height });
    });

    it("stay apart even where they have to cross", () => {
        const ids = ["a", "b", "c", "d", "e"];
        // Every pair of stages is connected, which can't be drawn without a crossing.
        const all = pairsOf(ids).map(([from, to]) => createTransition(`${from}->${to}`));
        const placed = layoutBlueprint(
            createFactory({ stages: ids.map((id) => createStage(id)), transitions: all }),
        );
        const vertical = placed.transitions.map(({ points }) =>
            partsOf(points).filter(({ width }) => width === 0),
        );
        for (const [a, b] of pairsOf(vertical)) {
            expect(a.some((part) => b.some((other) => touches(part, other)))).toBe(false);
        }
    });
});

it("leaves room to say who runs a group, also if only the group names somebody", () => {
    const heightOfGroup = (worker?: "agent:builder") => {
        const stages = [
            { ...createStage("group", { kind: "group" }), worker },
            ...nested("group", ["a"]),
        ];
        const { stages: placed } = layoutBlueprint(createFactory({ stages, transitions: [] }));
        return placed.find(({ stage }) => stage.id === "group")?.rect.height ?? 0;
    };
    expect(heightOfGroup("agent:builder") - heightOfGroup()).toBe(
        GROUP_FOOTER_HEIGHT - GROUP_BOTTOM_PADDING,
    );
});

it("leaves out transitions to stages that don't exist", () => {
    const factory = createFactory({
        stages: [createStage("a")],
        transitions: [createTransition("a->gone")],
    });
    expect(layoutBlueprint(factory).transitions).toEqual([]);
});

it("lays out a factory without stages", () => {
    expect(layoutBlueprint(createFactory({}))).toEqual({
        stages: [],
        transitions: [],
        integrations: [],
    });
});
