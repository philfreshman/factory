import { useMemo } from "react";
import type { DefinitionId, Factory } from "../types";
import { GraphCanvas } from "./canvas/graph-canvas";
import { rememberedView } from "./canvas/remembered-view";
import { DefinitionNodeView, HeadingNodeView } from "./dependencies/definition-node";
import { DependencyEdgeView } from "./dependencies/dependency-edge";
import { toGraph } from "./dependencies/flow";
import { layoutDependencies } from "./dependencies/layout";

export interface DependencyGraphProps {
    factory: Factory;
    selected: DefinitionId | null;
    onSelect: (id: DefinitionId | null) => void;
}

const REMEMBERED_VIEW = rememberedView("factory-dependencies-view");
const NODE_TYPES = { definition: DefinitionNodeView, heading: HeadingNodeView };
const EDGE_TYPES = { dependency: DependencyEdgeView };

export function DependencyGraph({ factory, selected, onSelect }: DependencyGraphProps) {
    const layout = useMemo(() => layoutDependencies(factory), [factory]);
    const { nodes, edges } = useMemo(
        () => toGraph(layout, factory, selected),
        [layout, factory, selected],
    );

    /** The blueprint and the heading aren't definitions, so they select nothing. */
    function selectDefinition(nodeId: string) {
        onSelect(factory.definitions.find(({ id }) => id === nodeId)?.id ?? null);
    }

    return (
        <GraphCanvas
            label={`Dependencies of ${factory.name}`}
            rememberedView={REMEMBERED_VIEW}
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onPickNode={selectDefinition}
            onPickNothing={() => onSelect(null)}
        />
    );
}
