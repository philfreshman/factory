import { type Node, type NodeHandle, Position } from "@xyflow/react";
import type { Rect } from "./geometry";

interface PlacedNode<Type extends string, Data extends Record<string, unknown>> {
    id: string;
    type: Type;
    rect: Rect;
    data: Data;
}

/** For the first drawing, until the library finds the ones in `CardFrame`. */
const HANDLES: NodeHandle[] = [
    { type: "source", position: Position.Bottom, x: 0, y: 0 },
    { type: "target", position: Position.Top, x: 0, y: 0 },
];

/** A node whose size is known, so that the library draws it without measuring it first. */
export function toFlowNode<Type extends string, Data extends Record<string, unknown>>({
    id,
    type,
    rect: { x, y, width, height },
    data,
}: PlacedNode<Type, Data>) {
    return {
        id,
        type,
        data,
        position: { x, y },
        width,
        height,
        measured: { width, height },
        handles: HANDLES,
        focusable: false,
    } satisfies Node<Data, Type>;
}

const FOCUS_OUTLINE =
    "rounded-lg outline-offset-3 outline-selected focus-visible:outline-2 focus-visible:outline-solid";

/** What makes a node a button that the keyboard reaches. */
export function selectableNode(label: string, isSelected: boolean) {
    return {
        focusable: true,
        className: `cursor-pointer! ${FOCUS_OUTLINE}`,
        ariaRole: "button",
        ariaLabel: label,
        domAttributes: { "aria-pressed": isSelected, "aria-roledescription": undefined },
    } satisfies Partial<Node>;
}
