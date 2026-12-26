import type { Dependency } from "../../types";

/** Without duplicates, and also what is reached through others. */
export interface Related {
    nodes: Set<string>;
    edges: Set<string>;
}

export function edgeId({ from, to }: Pick<Dependency, "from" | "to">): string {
    return `${from}->${to}`;
}

/** Everything that `id` needs and everything that needs it, directly and indirectly. */
export function findRelated(id: string, dependencies: Dependency[]): Related {
    const needed = reach(id, dependencies, "from", "to");
    const needing = reach(id, dependencies, "to", "from");
    const edges = dependencies.filter(
        ({ from, to }) =>
            (needed.has(from) && needed.has(to)) || (needing.has(from) && needing.has(to)),
    );
    return { nodes: new Set([...needed, ...needing]), edges: new Set(edges.map(edgeId)) };
}

function reach(
    start: string,
    dependencies: Dependency[],
    near: "from" | "to",
    far: "from" | "to",
): Set<string> {
    const reached = new Set([start]);
    // A `Set` also visits what is added during the loop.
    for (const id of reached) {
        for (const dependency of dependencies) {
            if (dependency[near] === id) reached.add(dependency[far]);
        }
    }
    return reached;
}
