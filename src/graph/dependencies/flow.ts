import { BLUEPRINT_ID, type DefinitionId, type Dependency, type Factory } from "../../types";
import type { Emphasis } from "../canvas/arrow-line";
import { selectableNode, toFlowNode } from "../canvas/flow-node";
import type { Rect } from "../canvas/geometry";
import type { DefinitionNode, HeadingNode } from "./definition-node";
import type { DependencyEdge } from "./dependency-edge";
import type { DependencyLayout, PlacedDependency } from "./layout";

const HEADING_ID = "alone-heading";
const HEADING_TEXT = "Without dependencies";

export type DependencyNode = DefinitionNode | HeadingNode;

export function toGraph(
    layout: DependencyLayout,
    factory: Factory,
    selected: DefinitionId | null,
): { nodes: DependencyNode[]; edges: DependencyEdge[] } {
    const isShown = selected !== null && layout.cards.has(selected);
    const related = isShown ? findNeighbours(selected, factory.dependencies) : undefined;
    const cards = [...layout.cards].map(([id, rect]) =>
        toCard(id, rect, factory, selected, related),
    );
    const heading = layout.aloneHeading ? [toHeading(layout.aloneHeading)] : [];
    return {
        nodes: [...cards, ...heading],
        edges: layout.dependencies.map((placed) => toEdge(placed, factory, selected, related)),
    };
}

function toCard(
    id: string,
    rect: Rect,
    factory: Factory,
    selected: DefinitionId | null,
    related: Set<string> | undefined,
): DefinitionNode {
    const definition = factory.definitions.find((candidate) => candidate.id === id);
    const { kind, name } = definition ?? ({ kind: BLUEPRINT_ID, name: factory.name } as const);
    const isSelected = id === selected;
    const isDimmed = related !== undefined && !related.has(id);
    return {
        ...toFlowNode({
            id,
            rect,
            type: "definition",
            data: { kind, name, isSelected, isDimmed },
        }),
        zIndex: 1,
        ...(definition && selectableNode(`${name}, ${kind}`, isSelected)),
    };
}

function toHeading(rect: Rect): HeadingNode {
    return toFlowNode({ id: HEADING_ID, rect, type: "heading", data: { text: HEADING_TEXT } });
}

function toEdge(
    { dependency, points }: PlacedDependency,
    factory: Factory,
    selected: DefinitionId | null,
    related: Set<string> | undefined,
): DependencyEdge {
    const { from, to } = dependency;
    return {
        id: `${from}->${to}`,
        type: "dependency",
        source: from,
        target: to,
        data: { points, emphasis: emphasisOf(dependency, related && selected) },
        ariaLabel: `${nameOf(from, factory)} needs ${nameOf(to, factory)}`,
        domAttributes: { "aria-roledescription": undefined },
    };
}

function emphasisOf({ from, to }: Dependency, selected: DefinitionId | null | undefined): Emphasis {
    if (!selected) return "none";
    return from === selected || to === selected ? "selected" : "dimmed";
}

/** Only the direct ones: the parts of a factory name each other in circles, so all are related. */
function findNeighbours(id: DefinitionId, dependencies: Dependency[]): Set<string> {
    const touching = dependencies.filter(({ from, to }) => from === id || to === id);
    return new Set([id, ...touching.flatMap(({ from, to }) => [from, to])]);
}

function nameOf(id: string, factory: Factory): string {
    const definition = factory.definitions.find((candidate) => candidate.id === id);
    return definition ? `${definition.name} ${definition.kind}` : BLUEPRINT_ID;
}
