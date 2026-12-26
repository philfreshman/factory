import { describe, expect, it } from "vitest";
import { fixture } from "../../../model/fixture";
import { BLUEPRINT_ID, type Factory } from "../../types";
import { createDependencyFactory, overlaps, pairsOf, partsOf } from "../testing";
import { type DependencyLayout, layoutDependencies } from "./layout";

const chain = createDependencyFactory(["a", "b", "c", "d"], ["a->b", "b->c", "c->d", "a->d"]);
const cycle = createDependencyFactory(["a", "b", "c", "d"], ["a->b", "b->c", "c->a", "c->d"]);

const factories: [string, Factory][] = [
    ["the sample", fixture],
    ["a chain with a shortcut", chain],
    ["a cycle", cycle],
];

function cardOf(layout: DependencyLayout, id: string) {
    const rect = layout.cards.get(id);
    if (!rect) throw new Error(`No card ${id}`);
    return rect;
}

describe.each(factories)("layout of %s", (_, factory) => {
    const layout = layoutDependencies(factory);

    it("places every definition and the blueprint, without overlaps", () => {
        const ids = [BLUEPRINT_ID, ...factory.definitions.map(({ id }) => id)];
        expect([...layout.cards.keys()].toSorted()).toEqual(ids.toSorted());
        for (const [a, b] of pairsOf([...layout.cards.values()])) {
            expect(overlaps(a, b)).toBe(false);
        }
    });

    it("draws every dependency from the edge of one card to the edge of the other", () => {
        expect(layout.dependencies).toHaveLength(factory.dependencies.length);
        for (const { dependency, points } of layout.dependencies) {
            const from = cardOf(layout, dependency.from);
            const to = cardOf(layout, dependency.to);
            expect([from.x, from.x + from.width]).toContain(points[0]?.x);
            expect([to.x, to.x + to.width]).toContain(points.at(-1)?.x);
        }
    });

    it("draws no line over a card", () => {
        const flat = layout.dependencies.flatMap(({ points }) =>
            partsOf(points).filter(({ height }) => height === 0),
        );
        for (const card of layout.cards.values()) {
            expect(flat.some((part) => overlaps(part, card))).toBe(false);
        }
    });
});

it("puts what needs something left of it", () => {
    for (const factory of [fixture, chain]) {
        const layout = layoutDependencies(factory);
        for (const { from, to } of factory.dependencies) {
            expect(cardOf(layout, from).x).toBeLessThan(cardOf(layout, to).x);
        }
    }
});

it("turns back only one line of a cycle", () => {
    const layout = layoutDependencies(cycle);
    const back = layout.dependencies.filter(
        ({ dependency: { from, to } }) => cardOf(layout, from).x >= cardOf(layout, to).x,
    );
    expect(back.map(({ dependency }) => dependency.from)).toEqual(["rule:c"]);
});

it("puts definitions without dependencies below the graph, under a heading", () => {
    const layout = layoutDependencies(fixture);
    const heading = layout.aloneHeading;
    const guard = cardOf(layout, "hook:guard");
    expect(heading).toBeDefined();
    if (!heading) return;
    expect(guard.y).toBeGreaterThan(heading.y);
    for (const [id, card] of layout.cards) {
        if (id !== "hook:guard") expect(card.y + card.height).toBeLessThan(heading.y);
    }
});

it("ignores a definition that names itself or something unknown", () => {
    const layout = layoutDependencies(createDependencyFactory(["a"], ["a->a", "a->gone"]));
    expect(layout.dependencies).toEqual([]);
});
