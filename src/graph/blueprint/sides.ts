import { type Link, mustCross, type Side } from "./link";

/**
 * Puts each link at the side where it crosses the fewest others. No two links cross if two sides are
 * enough for that.
 */
export function chooseSides(links: Link[], sides: Side[]): Map<Link, Side> {
    const chosen = new Map<Link, Side>();
    for (const link of byCrossing(links)) chosen.set(link, bestSide(link, sides, chosen));
    return chosen;
}

/** Each link after one that it must not share a side with, so that its side follows from that one. */
function byCrossing(links: Link[]): Set<Link> {
    const ordered = new Set<Link>();
    for (const link of links) {
        ordered.add(link);
        // A `Set` also visits what is added during the loop.
        for (const visited of ordered) {
            for (const other of links) if (mustCross(visited, other)) ordered.add(other);
        }
    }
    return ordered;
}

function bestSide(link: Link, sides: Side[], chosen: Map<Link, Side>): Side {
    const costs = sides.map((side) => {
        const neighbors = [...chosen.keys()].filter((other) => chosen.get(other) === side);
        const crossings = neighbors.filter((other) => mustCross(link, other)).length;
        return { side, crossings, count: neighbors.length };
    });
    costs.sort((a, b) => a.crossings - b.crossings || a.count - b.count);
    return costs[0]?.side ?? "right";
}
