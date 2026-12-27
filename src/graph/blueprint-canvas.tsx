import { useMemo } from "react";
import type { BlueprintSelection, Factory } from "../types";
import { stageOfNode, toEdges, toNodes } from "./blueprint/flow";
import { IntegrationsNodeView } from "./blueprint/integrations-node";
import { layoutBlueprint } from "./blueprint/layout";
import { GroupNodeView, StageNodeView } from "./blueprint/stage-node";
import { TransitionEdgeView } from "./blueprint/transition-edge";
import { GraphCanvas } from "./canvas/graph-canvas";

export interface BlueprintCanvasProps {
    factory: Factory;
    selection: BlueprintSelection;
    /** Marks the stages where Jev changes something. */
    isJevOn: boolean;
    onSelect: (selection: BlueprintSelection) => void;
}

const NODE_TYPES = {
    stage: StageNodeView,
    // Not `group`, which the library styles itself.
    "stage-group": GroupNodeView,
    integrations: IntegrationsNodeView,
};
const EDGE_TYPES = { transition: TransitionEdgeView };

export function BlueprintCanvas({ factory, selection, isJevOn, onSelect }: BlueprintCanvasProps) {
    const layout = useMemo(() => layoutBlueprint(factory), [factory]);
    const nodes = useMemo(
        () => toNodes(layout, factory, selection, isJevOn),
        [layout, factory, selection, isJevOn],
    );
    const edges = useMemo(() => toEdges(layout, factory, selection), [layout, factory, selection]);

    return (
        <GraphCanvas
            label={`Blueprint of ${factory.name}`}
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onPickNode={(id) => onSelect({ type: "stage", id: stageOfNode(id) })}
            onPickEdge={(id) => onSelect({ type: "transition", id })}
            onPickNothing={() => onSelect(null)}
        />
    );
}
