import type { Transition } from "../../types";
import { type Point, type Rect, rectAround } from "../canvas/geometry";
import { labelWidth } from "./label";
import { planLanes } from "./lanes";
import { type ColumnCard, firstRow, type Link, rowSpan, type Side } from "./link";
import { placePorts, type Ports } from "./ports";
import { chooseSides } from "./sides";
import { LABEL_HEIGHT, LABEL_MARGIN, PARALLEL_DISTANCE } from "./sizes";

export interface Route {
    transition: Transition;
    /** The bends of the line, from the stage it leaves to the one it reaches. */
    points: Point[];
    /** Where the gate and the limit are shown. */
    label?: Rect;
}

export interface ColumnRoutes {
    routes: Route[];
    /** The room that the lanes need beside the widest card. */
    gutters: Record<Side, number>;
}

const DIRECTION: Record<Side, number> = { left: -1, right: 1 };

export function routeLinks(cards: ColumnCard[], links: Link[], sides: Side[]): ColumnRoutes {
    const neighbors = links.filter((link) => rowSpan(link) === 1);
    const others = links.filter((link) => rowSpan(link) !== 1);
    const sideOf = chooseSides(others, sides);
    const halfWidth = Math.max(0, ...cards.map((card) => card.width)) / 2;
    const left = routeSide(
        others.filter((link) => sideOf.get(link) === "left"),
        "left",
        halfWidth,
    );
    const right = routeSide(
        others.filter((link) => sideOf.get(link) === "right"),
        "right",
        halfWidth,
    );
    return {
        routes: [...routeNeighbors(neighbors), ...left.routes, ...right.routes],
        gutters: { left: left.width, right: right.width },
    };
}

function routeNeighbors(links: Link[]): Route[] {
    const byRow = new Map<number, Link[]>();
    for (const link of links)
        byRow.set(firstRow(link), [...(byRow.get(firstRow(link)) ?? []), link]);
    return [...byRow.values()].flatMap(routeParallel);
}

/** Straight arrows next to each other. The ones that go down are at the left. */
function routeParallel(links: Link[]): Route[] {
    const downFirst = links.toSorted((a, b) => Number(goesUp(a)) - Number(goesUp(b)));
    const xs = parallelPositions(downFirst.map((link) => labelWidth(link.transition)));
    return downFirst.map((link, i) => straightRoute(link, xs[i] ?? 0));
}

/** Centered around 0, and wide enough apart for the labels. */
function parallelPositions(labelWidths: number[]): number[] {
    const xs: number[] = [];
    let previousWidth = 0;
    for (const width of labelWidths) {
        const previous = xs.at(-1);
        const step = Math.max(PARALLEL_DISTANCE, (previousWidth + width) / 2 + LABEL_MARGIN);
        xs.push(previous === undefined ? 0 : previous + step);
        previousWidth = width;
    }
    const middle = (xs.at(-1) ?? 0) / 2;
    return xs.map((x) => x - middle);
}

function straightRoute(link: Link, x: number): Route {
    const { from, to } = link;
    const start = { x, y: goesUp(link) ? from.top : from.top + from.height };
    const end = { x, y: goesUp(link) ? to.top + to.height : to.top };
    return withLabel(link.transition, [start, end], { x, y: (start.y + end.y) / 2 });
}

function goesUp({ from, to }: Link): boolean {
    return to.index < from.index;
}

function routeSide(links: Link[], side: Side, halfWidth: number) {
    const { laneOf, distances, width } = planLanes(links);
    const portsOf = placePorts(laneOf);
    const routes = links.map((link) => {
        const laneX = halfWidth + (distances[laneOf.get(link) ?? 0] ?? 0);
        return laneRoute(link, DIRECTION[side], laneX, portsOf.get(link) ?? { from: 0, to: 0 });
    });
    return { routes, width };
}

function laneRoute(link: Link, direction: number, laneX: number, ports: Ports): Route {
    const x = direction * laneX;
    const points = [
        { x: (direction * link.from.width) / 2, y: ports.from },
        { x, y: ports.from },
        { x, y: ports.to },
        { x: (direction * link.to.width) / 2, y: ports.to },
    ];
    return withLabel(link.transition, points, { x, y: (ports.from + ports.to) / 2 });
}

function withLabel(transition: Transition, points: Point[], center: Point): Route {
    const width = labelWidth(transition);
    return width === 0
        ? { transition, points }
        : { transition, points, label: rectAround(center, width, LABEL_HEIGHT) };
}
