import type { Line } from "./columns";

const SWEEPS = 12;

/**
 * Sorts the ids in each column so that few lines cross. Each sweep puts an id at the average height of
 * the ones it is connected to in the column before, and the best result of all sweeps wins.
 */
export function orderColumns(columns: string[][], lines: Line[]): string[][] {
    let best = columns;
    let current = columns;
    for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
        current = sweep % 2 === 0 ? sweepRight(current, lines) : sweepLeft(current, lines);
        if (countCrossings(current, lines) < countCrossings(best, lines)) best = current;
    }
    return best;
}

function sweepRight(columns: string[][], lines: Line[]): string[][] {
    const sorted: string[][] = [];
    for (const column of columns) sorted.push(sortByNeighbors(column, sorted.at(-1), lines));
    return sorted;
}

function sweepLeft(columns: string[][], lines: Line[]): string[][] {
    return sweepRight(columns.toReversed(), lines).toReversed();
}

function sortByNeighbors(column: string[], fixed: string[] | undefined, lines: Line[]): string[] {
    if (!fixed) return column;
    const heights = new Map(
        column.map((id, i) => [id, averageHeight(id, fixed, lines) ?? relativeHeight(i, column)]),
    );
    return column.toSorted((a, b) => (heights.get(a) ?? 0) - (heights.get(b) ?? 0));
}

function averageHeight(id: string, fixed: string[], lines: Line[]): number | undefined {
    const heights = lines
        .filter(({ from, to }) => from === id || to === id)
        .map(({ from, to }) => fixed.indexOf(from === id ? to : from))
        .filter((index) => index >= 0)
        .map((index) => relativeHeight(index, fixed));
    if (heights.length === 0) return undefined;
    return heights.reduce((sum, height) => sum + height, 0) / heights.length;
}

/** From 0 to 1, because columns of different lengths are centered beside each other. */
function relativeHeight(index: number, column: string[]): number {
    return (index + 0.5) / column.length;
}

export function countCrossings(columns: string[][], lines: Line[]): number {
    return columns.reduce((sum, column, i) => {
        const next = columns[i + 1];
        return next ? sum + crossingsBetween(column, next, lines) : sum;
    }, 0);
}

function crossingsBetween(left: string[], right: string[], lines: Line[]): number {
    const pairs = lines
        .map(({ from, to }) => ({ start: left.indexOf(from), end: right.indexOf(to) }))
        .filter(({ start, end }) => start >= 0 && end >= 0);
    const crossing = pairs.flatMap((a) => pairs.filter((b) => a.start < b.start && a.end > b.end));
    return crossing.length;
}
