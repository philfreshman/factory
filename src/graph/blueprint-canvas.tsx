import { useMemo } from "react";
import type { BlueprintSelection, Factory } from "../types";
import { stageOfNode, toEdges, toNodes } from "./blueprint/flow";
import { IntegrationsNodeView } from "./blueprint/integrations-node";
import { layoutBlueprint } from "./blueprint/layout";
import { GroupNodeView, StageNodeView } from "./blueprint/stage-node";
import { TransitionEdgeView } from "./blueprint/transition-edge";
import { GraphCanvas } from "./canvas/graph-canvas";
import { rememberedView } from "./canvas/remembered-view";

export interface BlueprintCanvasProps {
    factory: Factory;
    selection: BlueprintSelection;
    onSelect: (selection: BlueprintSelection) => void;
}

const REMEMBERED_VIEW = rememberedView("factory-blueprint-view");
const NODE_TYPES = {
    stage: StageNodeView,
    // Not `group`, which the library styles itself.
    "stage-group": GroupNodeView,
    integrations: IntegrationsNodeView,
};
const EDGE_TYPES = { transition: TransitionEdgeView };

export function BlueprintCanvas({ factory, selection, onSelect }: BlueprintCanvasProps) {
    const layout = useMemo(() => layoutBlueprint(factory), [factory]);
    const nodes = useMemo(() => toNodes(layout, factory, selection), [layout, factory, selection]);
    const edges = useMemo(() => toEdges(layout, factory, selection), [layout, factory, selection]);

    return (
        <GraphCanvas
            label={`Blueprint of ${factory.name}`}
            rememberedView={REMEMBERED_VIEW}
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
