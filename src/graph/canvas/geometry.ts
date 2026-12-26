export interface Point {
    x: number;
    y: number;
}

export interface Rect extends Point {
    width: number;
    height: number;
}

const DEGREES_PER_RADIAN = 180 / Math.PI;

export function movePoint(point: Point, by: Point): Point {
    return { x: point.x + by.x, y: point.y + by.y };
}

export function moveRect(rect: Rect, by: Point): Rect {
    return { ...rect, x: rect.x + by.x, y: rect.y + by.y };
}

export function rectAround(center: Point, width: number, height: number): Rect {
    return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

/** Lines through the points, with an arc at each bend. */
export function roundedPath(points: Point[], radius: number): string {
    return points
        .map((point, i) => pathStep(points[i - 1], point, points[i + 1], radius))
        .join(" ");
}

function pathStep(
    previous: Point | undefined,
    point: Point,
    next: Point | undefined,
    radius: number,
): string {
    if (!previous) return `M ${format(point)}`;
    if (!next) return `L ${format(point)}`;
    // Half of the shorter side, so that the arcs of two bends never overlap.
    const reach = Math.min(radius, distance(previous, point) / 2, distance(point, next) / 2);
    const enter = pointTowards(point, previous, reach);
    const leave = pointTowards(point, next, reach);
    return `L ${format(enter)} Q ${format(point)} ${format(leave)}`;
}

/** A curve through the points that is horizontal at each of them. */
export function curvedPath(points: Point[]): string {
    return points.map((point, i) => curveStep(points[i - 1], point)).join(" ");
}

function curveStep(previous: Point | undefined, point: Point): string {
    if (!previous) return `M ${format(point)}`;
    const middle = (previous.x + point.x) / 2;
    return `C ${middle} ${previous.y} ${middle} ${point.y} ${format(point)}`;
}

export interface LineEnds {
    start: Point;
    beforeTip: Point;
    tip: Point;
}

export function endsOf(points: Point[]): LineEnds | undefined {
    const start = points[0];
    const beforeTip = points.at(-2);
    const tip = points.at(-1);
    return start && beforeTip && tip && { start, beforeTip, tip };
}

/** Degrees from pointing right, clockwise. */
export function angleOf(from: Point, to: Point): number {
    return Math.atan2(to.y - from.y, to.x - from.x) * DEGREES_PER_RADIAN;
}

function distance(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function pointTowards(from: Point, to: Point, length: number): Point {
    const whole = distance(from, to);
    if (whole === 0) return from;
    const part = length / whole;
    return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
}

function format(point: Point): string {
    return `${point.x} ${point.y}`;
}
