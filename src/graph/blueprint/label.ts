import type { Transition } from "../../types";
import { LABEL_GAP, LABEL_ICON_SIZE, LABEL_PADDING } from "./sizes";

/** A little more than a digit or a letter needs at the size of the label. */
const CHARACTER_WIDTH = 7.5;

export function limitText(limit: number): string {
    return `max ${limit}`;
}

/** 0 for a transition without a gate and a limit. */
export function labelWidth({ gate, limit }: Transition): number {
    const parts = [
        gate ? LABEL_ICON_SIZE : 0,
        limit === undefined ? 0 : limitText(limit).length * CHARACTER_WIDTH,
    ].filter((width) => width > 0);
    if (parts.length === 0) return 0;
    const content = parts.reduce((sum, width) => sum + width, 0);
    return content + LABEL_GAP * (parts.length - 1) + LABEL_PADDING * 2;
}
