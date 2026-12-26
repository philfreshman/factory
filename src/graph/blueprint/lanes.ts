import { labelWidth } from "./label";
import { type Link, rowSpan, shareRow } from "./link";
import { FIRST_LANE_DISTANCE, LABEL_MARGIN, LANE_DISTANCE } from "./sizes";

export interface Lanes {
    /** 0 is the lane next to the cards. */
    laneOf: Map<Link, number>;
    /** How far each lane is from the widest card of the column. */
    distances: number[];
    /** The room that all lanes need. */
    width: number;
}

/** Lanes for the links at one side. A link that reaches around another one runs further out. */
export function planLanes(links: Link[]): Lanes {
    const laneOf = assignLanes(links);
    return { laneOf, ...spreadLanes(laneOf) };
}

function assignLanes(links: Link[]): Map<Link, number> {
    const laneOf = new Map<Link, number>();
    const shortestFirst = links.toSorted((a, b) => rowSpan(a) - rowSpan(b));
    for (const link of shortestFirst) {
        const taken = [...laneOf]
            .filter(([other]) => shareRow(link, other))
            .map(([, lane]) => lane);
        laneOf.set(link, Math.max(-1, ...taken) + 1);
    }
    return laneOf;
}

function spreadLanes(laneOf: Map<Link, number>): Pick<Lanes, "distances" | "width"> {
    const distances: number[] = [];
    let edge = 0;
    for (const halfLabel of halfLabels(laneOf)) {
        const gap = distances.length === 0 ? firstGap(halfLabel) : LANE_DISTANCE;
        distances.push(edge + gap + halfLabel);
        edge += gap + halfLabel * 2;
    }
    return { distances, width: edge };
}

/** Half the width of the widest label in each lane. */
function halfLabels(laneOf: Map<Link, number>): number[] {
    const halves: number[] = [];
    for (const [{ transition }, lane] of laneOf) {
        halves[lane] = Math.max(halves[lane] ?? 0, labelWidth(transition) / 2);
    }
    return halves;
}

function firstGap(halfLabel: number): number {
    return Math.max(FIRST_LANE_DISTANCE - halfLabel, LABEL_MARGIN);
}
