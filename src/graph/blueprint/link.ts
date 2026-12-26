import type { Transition } from "../../types";

/** The card of a stage in its column. The column's middle is at x = 0. */
export interface ColumnCard {
    /** Position in the column, from the top. */
    index: number;
    top: number;
    height: number;
    width: number;
}

/** A transition between two cards of the same column. */
export interface Link {
    transition: Transition;
    from: ColumnCard;
    to: ColumnCard;
}

export type Side = "left" | "right";

export function firstRow({ from, to }: Link): number {
    return Math.min(from.index, to.index);
}

export function lastRow({ from, to }: Link): number {
    return Math.max(from.index, to.index);
}

export function rowSpan(link: Link): number {
    return lastRow(link) - firstRow(link);
}

/** Whether the two links have to cross when they run at the same side. */
export function mustCross(a: Link, b: Link): boolean {
    return startsInside(a, b) || startsInside(b, a);
}

function startsInside(inner: Link, outer: Link): boolean {
    const start = firstRow(inner);
    return start > firstRow(outer) && start < lastRow(outer) && lastRow(inner) > lastRow(outer);
}

/** Whether the two links pass or reach the same card. */
export function shareRow(a: Link, b: Link): boolean {
    return firstRow(a) <= lastRow(b) && firstRow(b) <= lastRow(a);
}
