import type { GraphLayout, GraphLine, GraphStage } from "../plugin/hooks/graph.mjs";
import {
    layoutBlueprint,
    type PlacedStage,
    type PlacedTransition,
} from "../src/graph/blueprint/layout.ts";
import { GROUP_HEADER_HEIGHT, LANE_RADIUS } from "../src/graph/blueprint/sizes.ts";
import {
    angleOf,
    endsOf,
    movePoint,
    moveRect,
    type Point,
    type Rect,
    roundedPath,
} from "../src/graph/canvas/geometry.ts";
import type { Factory } from "../src/types.ts";
import { HOOKS_FOLDER } from "./paths.ts";

export const LIVE_GRAPH_PATH = `${HOOKS_FOLDER}/graph-layout.mjs`;

/** Around the outermost cards and lanes, so that a thick border isn't cut off. */
const MARGIN = 4;

/**
 * The blueprint as the app draws it, for the live graph in Claude Code. The plugin runs without the
 * code of the app, so it gets the finished positions.
 */
export function layoutLiveGraph(factory: Factory): GraphLayout {
    const { stages, transitions } = layoutBlueprint(factory);
    const frame = frameAround(stages, transitions);
    const by = { x: -frame.x, y: -frame.y };
    return {
        width: Math.ceil(frame.width),
        height: Math.ceil(frame.height),
        stages: stages.map((placed) => describeStage(placed, by)),
        lines: transitions.flatMap((placed) => describeLine(placed, by)),
    };
}

export function toLiveGraphModule(layout: GraphLayout): string {
    return [
        "// Where the live graph draws each stage and line. `bun run write:graph` writes this file from",
        "// `factory.yaml`, so don't edit it.",
        "",
        '/** @type {import("./graph.mjs").GraphLayout} */',
        `export const GRAPH_LAYOUT = ${JSON.stringify(layout)};`,
        "",
    ].join("\n");
}

function frameAround(stages: PlacedStage[], transitions: PlacedTransition[]): Rect {
    const rects = [
        ...stages.map(({ rect }) => rect),
        ...transitions.flatMap(({ label }) => (label ? [label] : [])),
        ...transitions.flatMap(({ points }) =>
            points.map((point) => ({ ...point, width: 0, height: 0 })),
        ),
    ];
    const left = Math.min(...rects.map(({ x }) => x)) - MARGIN;
    const top = Math.min(...rects.map(({ y }) => y)) - MARGIN;
    const right = Math.max(...rects.map(({ x, width }) => x + width)) + MARGIN;
    const bottom = Math.max(...rects.map(({ y, height }) => y + height)) + MARGIN;
    return { x: left, y: top, width: right - left, height: bottom - top };
}

function describeStage({ stage, rect }: PlacedStage, by: Point): GraphStage {
    const { id, name, kind, color } = stage;
    const titleHeight = kind === "group" ? GROUP_HEADER_HEIGHT : rect.height;
    return { id, name, kind, color, ...roundRect(moveRect(rect, by)), titleHeight };
}

function describeLine({ transition, points, label }: PlacedTransition, by: Point): GraphLine[] {
    const moved = points.map((point) => roundPoint(movePoint(point, by)));
    const ends = endsOf(moved);
    if (!ends) return [];
    const { id, gate, limit } = transition;
    return [
        {
            id,
            path: roundedPath(moved, LANE_RADIUS),
            start: ends.start,
            tip: ends.tip,
            angle: angleOf(ends.beforeTip, ends.tip),
            label: label && roundRect(moveRect(label, by)),
            hasGate: gate !== undefined,
            limit,
        },
    ];
}

function roundRect({ x, y, width, height }: Rect): Rect {
    return { ...roundPoint({ x, y }), width: round(width), height: round(height) };
}

function roundPoint({ x, y }: Point): Point {
    return { x: round(x), y: round(y) };
}

/** Half a pixel is as exact as a screen shows it. */
function round(value: number): number {
    return Math.round(value * 2) / 2;
}
