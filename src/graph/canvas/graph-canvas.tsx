import {
    type Edge,
    type EdgeTypes,
    type Node,
    type NodeTypes,
    ReactFlow,
    useReactFlow,
    useViewportStore,
} from "@xyflow/react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import "@xyflow/react/base.css";
import { FIT_OPTIONS } from "./fit";
import "./graph-canvas.css";
import type { RememberedView } from "./remembered-view";
import { ZoomToolbar } from "./zoom-toolbar";

interface GraphCanvasProps {
    /** What the canvas shows, for people who can't see it. */
    label: string;
    rememberedView: RememberedView;
    nodes: Node[];
    edges: Edge[];
    nodeTypes: NodeTypes;
    edgeTypes: EdgeTypes;
    onPickNode: (id: string) => void;
    onPickEdge?: (id: string) => void;
    onPickNothing: () => void;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2;
const PICK_KEYS = ["Enter", " "];
const PICK_HINT = "Press Enter or Space to select, and Escape to select nothing.";
const KEYBOARD_HINTS = {
    "node.a11yDescription.default": PICK_HINT,
    "edge.a11yDescription.default": PICK_HINT,
};

/** A graph to look at: it can be moved, zoomed and selected from, and nothing in it can be changed. */
export function GraphCanvas({
    label,
    rememberedView,
    nodes,
    edges,
    nodeTypes,
    edgeTypes,
    onPickNode,
    onPickEdge,
    onPickNothing,
}: GraphCanvasProps) {
    const [firstView] = useState(rememberedView.read);

    // The library's own selection is off, because the page owns what is selected.
    function pickWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key === "Escape") return onPickNothing();
        if (!PICK_KEYS.includes(event.key) || !(event.target instanceof Element)) return;
        const { id } = (event.target as HTMLElement | SVGElement).dataset;
        if (!id) return;
        event.preventDefault();
        if (event.target.matches(".react-flow__edge")) onPickEdge?.(id);
        else onPickNode(id);
    }

    return (
        <ReactFlow
            className="graph-canvas bg-canvas"
            aria-label={label}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodeClick={(_, node) => onPickNode(node.id)}
            onEdgeClick={onPickEdge && ((_, edge) => onPickEdge(edge.id))}
            onPaneClick={onPickNothing}
            onKeyDown={pickWithKeyboard}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            edgesReconnectable={false}
            elementsSelectable={false}
            deleteKeyCode={null}
            selectionKeyCode={null}
            multiSelectionKeyCode={null}
            panActivationKeyCode={null}
            zoomOnDoubleClick={false}
            panOnScroll
            zIndexMode="manual"
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            defaultViewport={firstView ?? undefined}
            fitView={firstView === null}
            fitViewOptions={FIT_OPTIONS}
            onMoveEnd={(event, view) => {
                // Without an event the app moved the graph, and not a person.
                if (event) rememberedView.save(view);
            }}
            attributionPosition="bottom-left"
            ariaLabelConfig={KEYBOARD_HINTS}
        >
            <FitToContainer isRestored={firstView !== null} rememberedView={rememberedView} />
            <ZoomToolbar rememberedView={rememberedView} />
        </ReactFlow>
    );
}

interface FitToContainerProps {
    isRestored: boolean;
    rememberedView: RememberedView;
}

/** Fits the graph whenever the size of the canvas changes, but leaves a restored view as it was. */
function FitToContainer({ isRestored, rememberedView }: FitToContainerProps) {
    const { fitView } = useReactFlow();
    const width = useViewportStore((state) => state.width);
    const height = useViewportStore((state) => state.height);

    const lastSize = useRef<string | null>(null);

    useEffect(() => {
        if (width === 0 || height === 0) return;
        const size = `${width}x${height}`;
        const isFirstSize = lastSize.current === null;
        if (lastSize.current === size) return;
        lastSize.current = size;
        if (isFirstSize && isRestored) return;
        rememberedView.forget();
        void fitView(FIT_OPTIONS);
    }, [fitView, width, height, isRestored, rememberedView]);

    return null;
}
