import type { Edge, EdgeProps } from "@xyflow/react";
import { UserRoundIcon } from "lucide-react";
import type { Transition } from "../../types";
import { ArrowLine, type Emphasis } from "../canvas/arrow-line";
import { angleOf, endsOf, type Point, type Rect, roundedPath } from "../canvas/geometry";
import { describeGate, describeLimit } from "./describe";
import { limitText } from "./label";
import { LABEL_ICON_SIZE, LABEL_PADDING, LANE_RADIUS } from "./sizes";

export type TransitionEdge = Edge<
    { transition: Transition; points: Point[]; label?: Rect; emphasis: Emphasis },
    "transition"
>;

export function TransitionEdgeView({ data }: EdgeProps<TransitionEdge>) {
    const ends = data && endsOf(data.points);
    if (!ends) return null;
    const { transition, points, label, emphasis } = data;
    const { start, beforeTip, tip } = ends;
    return (
        <>
            <ArrowLine
                path={roundedPath(points, LANE_RADIUS)}
                start={start}
                tip={tip}
                angle={angleOf(beforeTip, tip)}
                emphasis={emphasis}
            />
            {label && <TransitionLabel transition={transition} rect={label} emphasis={emphasis} />}
        </>
    );
}

interface TransitionLabelProps {
    transition: Transition;
    rect: Rect;
    emphasis: Emphasis;
}

function TransitionLabel({ transition, rect, emphasis }: TransitionLabelProps) {
    const { gate, limit } = transition;
    const isHighlighted = emphasis !== "none";
    return (
        // The library lets only lines be clicked, and a label is an area.
        <g
            style={{ pointerEvents: "all" }}
            className={isHighlighted ? "text-accent-foreground" : "text-foreground"}
        >
            <rect
                {...rect}
                rx={rect.height / 2}
                className={
                    isHighlighted ? "fill-accent stroke-selected" : "fill-card stroke-edge/60"
                }
            />
            {gate && <GateIcon gate={gate} rect={rect} isHighlighted={isHighlighted} />}
            {limit !== undefined && <LimitText limit={limit} rect={rect} />}
        </g>
    );
}

interface GateIconProps {
    gate: string;
    rect: Rect;
    isHighlighted: boolean;
}

function GateIcon({ gate, rect, isHighlighted }: GateIconProps) {
    const description = describeGate(gate);
    return (
        <g className={isHighlighted ? undefined : "text-gate"}>
            <title>{description}</title>
            <UserRoundIcon
                aria-hidden
                x={rect.x + LABEL_PADDING}
                y={rect.y + (rect.height - LABEL_ICON_SIZE) / 2}
                size={LABEL_ICON_SIZE}
                strokeWidth={2.5}
            />
        </g>
    );
}

/** At the right end of the label, because the gate is at the left. */
function LimitText({ limit, rect }: { limit: number; rect: Rect }) {
    const description = describeLimit(limit);
    return (
        <g>
            <title>{description}</title>
            <text
                x={rect.x + rect.width - LABEL_PADDING * 1.5}
                y={rect.y + rect.height / 2}
                textAnchor="end"
                dominantBaseline="central"
                className="fill-current text-[12.5px] font-medium"
            >
                {limitText(limit)}
            </text>
        </g>
    );
}
