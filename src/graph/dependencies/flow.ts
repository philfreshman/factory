import { BLUEPRINT_ID, type DefinitionId, type Dependency, type Factory } from "../../types";
import type { Emphasis } from "../canvas/arrow-line";
import { selectableNode, toFlowNode } from "../canvas/flow-node";
import type { Rect } from "../canvas/geometry";
import type { DefinitionNode, HeadingNode } from "./definition-node";
import type { DependencyEdge } from "./dependency-edge";
import type { DependencyLayout, PlacedDependency } from "./layout";
import { edgeId, findRelated, type Related } from "./reach";

const HEADING_ID = "alone-heading";
const HEADING_TEXT = "Without dependencies";

export type DependencyNode = DefinitionNode | HeadingNode;

export function toGraph(
    layout: DependencyLayout,
    factory: Factory,
    selected: DefinitionId | null,
): { nodes: DependencyNode[]; edges: DependencyEdge[] } {
    const isShown = selected !== null && layout.cards.has(selected);
    const related = isShown ? findRelated(selected, factory.dependencies) : undefined;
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
    related: Related | undefined,
): DefinitionNode {
    const definition = factory.definitions.find((candidate) => candidate.id === id);
    const { kind, name } = definition ?? ({ kind: BLUEPRINT_ID, name: factory.name } as const);
    const isSelected = id === selected;
    const isDimmed = related !== undefined && !related.nodes.has(id);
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
    related: Related | undefined,
): DependencyEdge {
    const { from, to } = dependency;
    const id = edgeId(dependency);
    return {
        id,
        type: "dependency",
        source: from,
        target: to,
        data: { points, emphasis: emphasisOf(dependency, selected, related) },
        ariaLabel: `${nameOf(from, factory)} needs ${nameOf(to, factory)}`,
        domAttributes: { "aria-roledescription": undefined },
    };
}

function emphasisOf(
    dependency: Dependency,
    selected: DefinitionId | null,
    related: Related | undefined,
): Emphasis {
    if (!related) return "none";
    if (dependency.from === selected || dependency.to === selected) return "selected";
    return related.edges.has(edgeId(dependency)) ? "related" : "dimmed";
}

function nameOf(id: string, factory: Factory): string {
    const definition = factory.definitions.find((candidate) => candidate.id === id);
    return definition ? `${definition.name} ${definition.kind}` : BLUEPRINT_ID;
}
