import type { BlueprintSelection, Factory, Transition } from "../../types";
import type { Emphasis } from "../canvas/arrow-line";
import { selectableNode, toFlowNode } from "../canvas/flow-node";
import { describeStage, describeTransition, nestedStagesText, runnerOf } from "./describe";
import type { IntegrationsNode } from "./integrations-node";
import type { BlueprintLayout, PlacedIntegrations, PlacedStage, PlacedTransition } from "./layout";
import type { GroupNode, StageNode } from "./stage-node";
import type { TransitionEdge } from "./transition-edge";

/** A `:` can't be confused with the id of a stage. */
const INTEGRATIONS_PREFIX = "integrations:";

export type BlueprintNode = StageNode | GroupNode | IntegrationsNode;

export function toNodes(
    layout: BlueprintLayout,
    factory: Factory,
    selection: BlueprintSelection,
    isJevOn: boolean,
): BlueprintNode[] {
    return [
        ...layout.stages.map((placed) => toStageNode(placed, factory, selection, isJevOn)),
        ...layout.integrations.map(toIntegrationsNode),
    ];
}

/** The stage that a node belongs to: itself, or the one that its integrations are beside. */
export function stageOfNode(nodeId: string): string {
    return nodeId.startsWith(INTEGRATIONS_PREFIX)
        ? nodeId.slice(INTEGRATIONS_PREFIX.length)
        : nodeId;
}

function toStageNode(
    { stage, rect, depth }: PlacedStage,
    factory: Factory,
    selection: BlueprintSelection,
    isJevOn: boolean,
): StageNode | GroupNode {
    const isSelected = selection?.type === "stage" && selection.id === stage.id;
    const common = {
        zIndex: nodeLayer(depth),
        ...selectableNode(describeStage(stage, factory, isJevOn), isSelected),
    };
    const placed = { id: stage.id, rect };
    const hasJevMark = isJevOn && stage.jev !== undefined;
    if (stage.kind !== "group") {
        return {
            ...toFlowNode({ ...placed, type: "stage", data: { stage, isSelected, hasJevMark } }),
            ...common,
        };
    }
    const nestedStages = nestedStagesText(stage, factory.stages);
    const runner = runnerOf(stage, factory)?.replace(/^\w+:/, "");
    const data = { stage, isSelected, hasJevMark, nestedStages, runner };
    return { ...toFlowNode({ ...placed, type: "stage-group", data }), ...common };
}

function toIntegrationsNode({ stage, rect, depth }: PlacedIntegrations): IntegrationsNode {
    const id = `${INTEGRATIONS_PREFIX}${stage.id}`;
    const data = { integrations: stage.integrations };
    return {
        ...toFlowNode({ id, rect, type: "integrations", data }),
        zIndex: nodeLayer(depth),
        className: "cursor-pointer!",
    };
}

export function toEdges(
    layout: BlueprintLayout,
    factory: Factory,
    selection: BlueprintSelection,
): TransitionEdge[] {
    const position = ({ transition }: PlacedTransition) => factory.transitions.indexOf(transition);
    // The keyboard goes through the transitions in the order of the file.
    return layout.transitions
        .toSorted((a, b) => position(a) - position(b))
        .map((placed) => toEdge(placed, factory, selection));
}

function toEdge(
    { transition, points, label, depth }: PlacedTransition,
    factory: Factory,
    selection: BlueprintSelection,
): TransitionEdge {
    const isSelected = selection?.type === "transition" && selection.id === transition.id;
    return {
        id: transition.id,
        type: "transition",
        source: transition.from,
        target: transition.to,
        data: { transition, points, label, emphasis: emphasisOf(transition, selection) },
        zIndex: lineLayer(depth),
        focusable: true,
        className: "group/edge cursor-pointer!",
        ariaRole: "button",
        ariaLabel: describeTransition(transition, factory.stages),
        domAttributes: { "aria-pressed": isSelected, "aria-roledescription": undefined },
    };
}

function emphasisOf({ id, from, to }: Transition, selection: BlueprintSelection): Emphasis {
    if (selection?.type === "transition") return selection.id === id ? "selected" : "none";
    return selection && (selection.id === from || selection.id === to) ? "related" : "none";
}

/** The lines inside a group are above the group and below the cards in it. */
function lineLayer(depth: number): number {
    return depth * 2;
}

function nodeLayer(depth: number): number {
    return depth * 2 + 1;
}
