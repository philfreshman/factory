import { type ColumnCard, firstRow, lastRow, type Link } from "./link";

/** The y at which a link leaves the side of one card and reaches the side of the other. */
export interface Ports {
    from: number;
    to: number;
}

type End = keyof Ports;

interface CardEnd {
    link: Link;
    end: End;
}

/**
 * Spreads the ends of the links along the side of each card. What goes up is above what goes down, and
 * the link in the outer lane is on the outside, so that links with a common card don't cross.
 */
export function placePorts(laneOf: Map<Link, number>): Map<Link, Ports> {
    const ports = new Map([...laneOf.keys()].map((link) => [link, { from: 0, to: 0 }]));
    for (const [card, ends] of endsByCard([...laneOf.keys()])) {
        ends.sort((a, b) => portRank(a, laneOf) - portRank(b, laneOf));
        ends.forEach(({ link, end }, i) => {
            const port = ports.get(link);
            if (port) port[end] = card.top + (card.height * (i + 1)) / (ends.length + 1);
        });
    }
    return ports;
}

function endsByCard(links: Link[]): Map<ColumnCard, CardEnd[]> {
    const ends = new Map<ColumnCard, CardEnd[]>();
    for (const link of links) {
        for (const end of ["from", "to"] as const) {
            const card = link[end];
            ends.set(card, [...(ends.get(card) ?? []), { link, end }]);
        }
    }
    return ends;
}

/** Negative for a link that goes up, 0 for one that returns to its own card, positive for down. */
function portRank({ link, end }: CardEnd, laneOf: Map<Link, number>): number {
    const row = link[end].index;
    const lane = laneOf.get(link) ?? 0;
    if (firstRow(link) === lastRow(link)) return 0;
    const laneCount = laneOf.size;
    return row === lastRow(link) ? lane - laneCount : laneCount - lane;
}
