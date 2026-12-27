import { cn } from "@/lib/utils";
import type { Point } from "./geometry";

export type Emphasis = "none" | "related" | "selected" | "dimmed";

interface ArrowLineProps {
    path: string;
    start: Point;
    tip: Point;
    /** Where the arrowhead points: degrees from the right, clockwise. */
    angle: number;
    emphasis: Emphasis;
}

const START_RADIUS = 2;
/** Narrower than the space between two lanes, so that a click never hits the wrong one. */
const CLICK_WIDTH = 12;
const HIGHLIGHT_WIDTH = 6;
const FOCUS_WIDTH = 7;
const ARROWHEAD = "M 0 0 L -7 -3.5 L -7 3.5 Z";

const EMPHASIS_CLASS: Record<Emphasis, string> = {
    none: "text-edge",
    related: "text-selected",
    selected: "text-selected",
    dimmed: "text-edge opacity-20",
};

/** A line with a dot where it starts and an arrowhead where it ends. */
export function ArrowLine({ path, start, tip, angle, emphasis }: ArrowLineProps) {
    return (
        <g
            fill="none"
            className={cn(
                "transition-opacity motion-reduce:transition-none",
                EMPHASIS_CLASS[emphasis],
            )}
        >
            <path
                d={path}
                strokeWidth={FOCUS_WIDTH}
                className="stroke-selected/40 opacity-0 group-focus-visible/edge:opacity-100"
            />
            {(emphasis === "related" || emphasis === "selected") && (
                <path d={path} strokeWidth={HIGHLIGHT_WIDTH} className="stroke-highlight" />
            )}
            <path d={path} strokeWidth={CLICK_WIDTH} stroke="transparent" />
            <path d={path} stroke="currentColor" strokeWidth={emphasis === "selected" ? 2 : 1.25} />
            <circle cx={start.x} cy={start.y} r={START_RADIUS} fill="currentColor" />
            <path
                d={ARROWHEAD}
                fill="currentColor"
                transform={`translate(${tip.x} ${tip.y}) rotate(${angle})`}
            />
        </g>
    );
}
