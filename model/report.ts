import type { Problem } from "../src/types.ts";

/** Notes a problem and lets the caller go on, so that one broken file doesn't stop the rest. */
export type Report = (path: string, message: string) => void;

export interface ProblemList {
    report: Report;
    /** Sorted by path, and each problem only once. */
    all: () => Problem[];
}

export function createProblemList(): ProblemList {
    const problems = new Map<string, Problem>();
    return {
        report: (path, message) => problems.set(`${path}\n${message}`, { path, message }),
        all: () => [...problems.values()].toSorted(comparePaths),
    };
}

export function comparePaths(a: { path: string }, b: { path: string }): number {
    if (a.path === b.path) return 0;
    return a.path < b.path ? -1 : 1;
}

export function errorText(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
