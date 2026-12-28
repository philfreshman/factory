// What the parts of the panel share: how they look, and how they draw times as bars.

import type { Elements } from "claude-code";
import type {
    Choices,
    IssueStatus,
    IssueView,
    RoundView,
    StageColor,
    Step,
} from "../types/index.d.ts";

/** What the panel needs from the mod to draw and to react. */
export interface PanelContext {
    ui: Pick<Elements["desktop"], "Box" | "Button" | "Link" | "Text">;
    /** The terminal draws whole lines only, the others also parts of one. */
    isTerminal: boolean;
    /** The room for the panel, in character cells. */
    columns: number;
    rows: number;
    isFull: boolean;
    choices: Choices;
    choose: (choices: Partial<Choices>) => Promise<unknown>;
    /** Puts a text into the message box. The human sends it. */
    draft: (text: string) => Promise<unknown>;
    setFull: (isFull: boolean) => Promise<unknown>;
}

export const DELIVER_COMMAND = "/factory:deliver ";
export const TRACK_COLOR = "promptBorder";

/** Between the dark and the light shades of the app, because a mod can't tell which theme is on. */
const STAGE_COLORS: Record<StageColor, string> = {
    blue: "#5b8def",
    orange: "#e08a3c",
    pink: "#e0609f",
    purple: "#9b7be8",
    green: "#3fae6a",
    teal: "#2fa5bd",
};
const BAR_INK = "#111111";

export const ISSUE_LOOKS: Record<IssueStatus, { symbol: string; color: string }> = {
    running: { symbol: "●", color: "suggestion" },
    paused: { symbol: "‖", color: "warning" },
    waiting: { symbol: "!", color: "warning" },
    stopped: { symbol: "×", color: "error" },
    queued: { symbol: "○", color: "inactive" },
    finished: { symbol: "✓", color: "success" },
};
export const STEP_LOOKS: Record<Step["state"], { symbol: string; color: string; words: string }> = {
    finished: { symbol: "✓", color: "success", words: "done" },
    running: { symbol: "●", color: "suggestion", words: "running" },
    paused: { symbol: "‖", color: "warning", words: "paused" },
    skipped: { symbol: "–", color: "inactive", words: "skipped" },
    ahead: { symbol: "○", color: "inactive", words: "not reached" },
};

/** In percent. */
export const FULL_WIDTH = 100;
/** Room at the end of an axis, so that a round that has just started can be seen. */
const AXIS_ROOM = 1.02;

export interface Bar {
    key: string;
    start: number;
    end: number;
    color: string;
    /** Shows inside the bar if it fits. */
    mark?: string;
    /** Shows while the pointer is on the bar. */
    hint: string;
}

export interface Axis {
    start: number;
    end: number;
}

export function colorOf(color: StageColor | undefined): string {
    return color ? STAGE_COLORS[color] : TRACK_COLOR;
}

/** The space between the parts of the panel. The terminal draws the named steps as no line at all. */
export function gapOf({ isTerminal }: PanelContext) {
    return isTerminal ? 1 : "sm";
}

/** Such as `Review, 19:04 to 19:09: approved`. */
export function describeRound({ name, from, to, result }: RoundView): string {
    return `${name}, ${from} to ${to ?? "now"}${result ? `: ${result}` : ""}`;
}

/** The issue that the panel is about: the chosen one, or the one that matters most now. */
export function findSelected(issues: IssueView[], { issue: chosen }: Choices) {
    const byStatus = (...statuses: IssueStatus[]) =>
        issues.find(({ status }) => statuses.includes(status));
    return (
        issues.find(({ number }) => number === chosen) ??
        byStatus("running", "paused") ??
        byStatus("waiting", "stopped") ??
        issues.findLast(({ status }) => status === "finished") ??
        issues[0]
    );
}

/** Where things stand on an axis, in whole percent, because surfaces don't draw parts of one. */
export function placeOnAxis<Span extends Axis>(spans: Span[], axis: Axis) {
    const scale = FULL_WIDTH / Math.max(1, (axis.end - axis.start) * AXIS_ROOM);
    let at = 0;
    return spans.map((span) => {
        const start = Math.round((span.start - axis.start) * scale);
        const begin = Math.min(FULL_WIDTH - 1, Math.max(at, start));
        const end = Math.min(
            FULL_WIDTH,
            Math.max(begin + 1, Math.round((span.end - axis.start) * scale)),
        );
        const place = { span, skip: Math.max(0, begin - at), width: Math.max(0, end - begin) };
        at = Math.max(at, end);
        return place;
    });
}

/** Bars on a time axis. The hint of the one under the pointer shows on the line above. */
export function drawBars(bars: Bar[], axis: Axis, columns: number, { ui }: PanelContext) {
    const { Box, Text } = ui;
    let left = 0;
    return (
        <Box width="100%" height={1}>
            {placeOnAxis(bars, axis).flatMap(({ span: bar, skip, width }) => {
                left += skip + width;
                // The hints of the last ones would otherwise run out of the panel.
                const side = left < FULL_WIDTH / 2 ? { left: 0 } : { right: 0 };
                const fits = (width / FULL_WIDTH) * columns >= (bar.mark?.length ?? 0) + 1;
                return [
                    skip > 0 && <Box key={`skip-${bar.key}`} width={`${skip}%`} flexShrink={0} />,
                    <Box key={bar.key} width={`${width}%`} height={1} flexShrink={0}>
                        <Box width="100%" height={1} backgroundColor={bar.color}>
                            {bar.mark && fits && <Text color={BAR_INK}>{bar.mark}</Text>}
                        </Box>
                        <Box
                            position="absolute"
                            top={-1}
                            {...side}
                            display="none"
                            hover={{ display: "flex" }}
                            paddingX="xs"
                            flexShrink={0}
                            backgroundColor={TRACK_COLOR}
                        >
                            <Text wrap="truncate-end">{bar.hint}</Text>
                        </Box>
                    </Box>,
                ];
            })}
        </Box>
    );
}

/** One of several to choose from. The chosen one stands out. */
export function drawChoice(
    { key, label, isChosen }: { key: string; label: string; isChosen: boolean },
    choices: Partial<Choices>,
    context: PanelContext,
) {
    const { Box, Text } = context.ui;
    const content = (
        <Text weight={isChosen ? "semibold" : "regular"} dimColor={!isChosen}>
            {label}
        </Text>
    );
    return (
        <Box key={`box-${key}`} flexShrink={0} backgroundColor={isChosen ? TRACK_COLOR : undefined}>
            {drawPressable({ key, label, content }, () => context.choose(choices), context)}
        </Box>
    );
}

/**
 * Something to press that looks like text. A desktop leaves out the frame of a button only around a
 * box, and the terminal keeps a column free beside a box, which the narrow lines have no room for.
 */
export function drawPressable(
    { key, label, content }: { key: string; label: string; content: JSX.Element },
    onPress: () => Promise<unknown>,
    { ui: { Box, Button }, isTerminal }: PanelContext,
) {
    return (
        <Button key={key} label={label} plain onPress={onPress}>
            {isTerminal ? content : <Box>{content}</Box>}
        </Button>
    );
}

/** The part of a list that has room, so that the panel as a whole never has to scroll. */
export function takePage<Item>(items: Item[], page: number, size: number) {
    const pages = Math.max(1, Math.ceil(items.length / size));
    // A list can get shorter while its last page is open.
    const current = Math.min(page, pages - 1);
    return { shown: items.slice(current * size, (current + 1) * size), current, pages };
}

export function drawPager(
    { current, pages }: { current: number; pages: number },
    key: "queuePage" | "logPage",
    { ui: { Box, Button, Text }, choose }: PanelContext,
) {
    if (pages < 2) return null;
    const turnTo = (page: number) => () => choose({ [key]: page });
    return (
        <Box gap="sm" alignItems="center">
            {current > 0 && (
                <Button key={`${key}-back`} label="‹ Back" plain onPress={turnTo(current - 1)} />
            )}
            <Text dimColor tabular>
                {`${current + 1} of ${pages}`}
            </Text>
            {current < pages - 1 && (
                <Button key={`${key}-more`} label="More ›" plain onPress={turnTo(current + 1)} />
            )}
        </Box>
    );
}
