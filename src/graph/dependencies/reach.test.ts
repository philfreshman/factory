import { expect, it } from "vitest";
import { createDependencyFactory } from "../testing";
import { findRelated } from "./reach";

const related = (id: string, arrows: string[]) => {
    const { nodes, edges } = findRelated(id, createDependencyFactory([], arrows).dependencies);
    return { nodes: [...nodes].toSorted(), edges: [...edges].toSorted() };
};

it("finds what is needed and what needs it, directly and indirectly, but no siblings", () => {
    const arrows = ["top->middle", "middle->low", "low->bottom", "middle->sibling"];
    expect(related("rule:low", arrows)).toEqual({
        nodes: ["rule:bottom", "rule:low", "rule:middle", "rule:top"],
        edges: ["rule:low->rule:bottom", "rule:middle->rule:low", "rule:top->rule:middle"],
    });
});

it("ends in a cycle", () => {
    expect(related("rule:a", ["a->b", "b->a"]).nodes).toEqual(["rule:a", "rule:b"]);
});
