import { expect, it } from "vitest";
import { createDependencyFactory } from "../testing";
import { toGraph } from "./flow";
import { layoutDependencies } from "./layout";

const factory = createDependencyFactory(["a", "b", "c", "d"], ["a->b", "b->c", "a->d"]);
const layout = layoutDependencies(factory);

const dimmedIn = ({ nodes }: ReturnType<typeof toGraph>) =>
    nodes.flatMap((node) => (node.type === "definition" && node.data.isDimmed ? [node.id] : []));
const emphasisIn = ({ edges }: ReturnType<typeof toGraph>) =>
    Object.fromEntries(edges.map(({ id, data }) => [id, data?.emphasis]));

it("highlights the direct neighbours of the selected definition and dims the rest", () => {
    const graph = toGraph(layout, factory, "rule:c");
    expect(dimmedIn(graph).toSorted()).toEqual(["blueprint", "rule:a", "rule:d"]);
    expect(emphasisIn(graph)).toEqual({
        "rule:b->rule:c": "selected",
        "rule:a->rule:b": "dimmed",
        "rule:a->rule:d": "dimmed",
    });
});

it.each([null, "rule:gone" as const])("dims nothing when %s is selected", (selected) => {
    const graph = toGraph(layout, factory, selected);
    expect(dimmedIn(graph)).toEqual([]);
    expect(new Set(Object.values(emphasisIn(graph)))).toEqual(new Set(["none"]));
});
