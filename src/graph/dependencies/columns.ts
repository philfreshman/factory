export interface Line {
    from: string;
    to: string;
}

/**
 * The lines that lead back into a cycle. Without them, the rest has a clear order. Which line of a cycle
 * it is depends on `ids`: the first one ends up at the left.
 */
export function findReturnLines<L extends Line>(ids: string[], lines: L[]): Set<L> {
    const returns = new Set<L>();
    const open = new Set<string>();
    const done = new Set<string>();

    function visit(id: string) {
        open.add(id);
        for (const line of lines.filter(({ from }) => from === id)) {
            if (open.has(line.to)) returns.add(line);
            else if (!done.has(line.to)) visit(line.to);
        }
        open.delete(id);
        done.add(id);
    }

    for (const id of ids) if (!done.has(id)) visit(id);
    return returns;
}

/** The column of each id, so that every line goes to the right. The lines must not form a cycle. */
export function assignColumns(ids: string[], lines: Line[]): Map<string, number> {
    const columns = new Map<string, number>();

    function columnOf(id: string): number {
        const known = columns.get(id);
        if (known !== undefined) return known;
        const before = lines.filter(({ to }) => to === id).map(({ from }) => columnOf(from));
        const column = Math.max(-1, ...before) + 1;
        columns.set(id, column);
        return column;
    }

    for (const id of ids) columnOf(id);
    moveNextToNeeded(ids, lines, columns);
    return columns;
}

/** What nobody needs goes right beside what it needs itself, instead of far to the left. */
function moveNextToNeeded(ids: string[], lines: Line[], columns: Map<string, number>): void {
    const needed = new Set(lines.map(({ to }) => to));
    for (const id of ids.filter((candidate) => !needed.has(candidate))) {
        const targets = lines.filter(({ from }) => from === id);
        if (targets.length === 0) continue;
        const nearest = Math.min(...targets.map(({ to }) => columns.get(to) ?? 0));
        columns.set(id, Math.max(0, nearest - 1));
    }
}
