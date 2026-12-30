// What the parts of the panel share: how things look, and small pieces that they draw with.

import type { Elements } from "claude-code";
import type { Choices, IssueStatus, IssueView, Step } from "../types/index.d.ts";

/** What the panel needs from the mod to draw and to react. */
export interface PanelContext {
    ui: Pick<Elements["desktop"], "Box" | "Button" | "Link" | "Text">;
    /** The terminal draws whole lines only, the others also parts of one. */
    isTerminal: boolean;
    /** The room for the panel, in character cells. */
    columns: number;
    choices: Choices;
    choose: (choices: Partial<Choices>) => Promise<unknown>;
    /** Puts a text into the message box. The human sends it. */
    draft: (text: string) => Promise<unknown>;
}

export const DELIVER_COMMAND = "/factory:deliver ";
export const TRACK_COLOR = "promptBorder";
/** How high a bar is where a surface can draw a part of a line. */
const BAR_HEIGHT = 0.3;
/** How far the mark of a pressable below the pointer reaches past its text. */
const PRESS_PADDING = { x: 1, y: 0.4 };
/** At most what the border and the padding of a card take from its width. */
export const CARD_COLUMNS = 6;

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
    skipped: { symbol: "–", color: TRACK_COLOR, words: "skipped" },
    ahead: { symbol: "○", color: TRACK_COLOR, words: "not reached" },
};

export interface Segment {
    color: string;
    /** How much of the bar it takes, compared with the others. */
    share: number;
}

/** The space between the parts of the panel. The terminal draws small named steps as no line at all. */
export function gapOf({ isTerminal }: PanelContext) {
    return isTerminal ? 1 : "md";
}

/** The space between lines that belong together. */
export function lineGapOf({ isTerminal }: PanelContext) {
    return isTerminal ? 0 : "xs";
}

/** The space between the border of a card and what it holds. */
export function cardPaddingOf({ isTerminal }: PanelContext) {
    return isTerminal ? ({ x: 1, y: 0 } as const) : ({ x: "lg", y: "md" } as const);
}

export function drawCard(content: JSX.Element, context: PanelContext, color = TRACK_COLOR) {
    const { Box } = context.ui;
    const padding = cardPaddingOf(context);
    return (
        <Box
            width="100%"
            flexDirection="column"
            paddingX={padding.x}
            paddingY={padding.y}
            borderStyle="round"
            borderColor={color}
        >
            {content}
        </Box>
    );
}

export function hasStatus(...statuses: IssueStatus[]) {
    return ({ status }: IssueView) => statuses.includes(status);
}

/** The issue that the panel is about: the chosen one, or the one that matters most now. */
export function findSelected(issues: IssueView[], { issue: chosen }: Choices) {
    return (
        issues.find(({ number }) => number === chosen) ??
        issues.find(hasStatus("running", "paused")) ??
        issues.find(hasStatus("waiting", "stopped")) ??
        issues.findLast(hasStatus("finished")) ??
        issues[0]
    );
}

/** What to choose to see one issue. */
export function showIssue(number: number): Partial<Choices> {
    return { issue: number, stage: null, tab: "issue" };
}

export function colorOfStep(step: Step, { status, steps, rounds }: IssueView): string {
    const current = rounds.at(-1)?.stage;
    if (step.id === current && (status === "waiting" || status === "stopped")) {
        return ISSUE_LOOKS[status].color;
    }
    // The issue went back to an earlier stage, so this one has to run again.
    const isUndone = steps.indexOf(step) > steps.findIndex(({ id }) => id === current);
    if (step.state === "finished" && isUndone) return "warning";
    return STEP_LOOKS[step.state].color;
}

/** Such as `13 min · changes`, or `1 h 8 min · 2 rounds`. */
export function describeStep({ state, time, rounds, result }: Step): string {
    if (rounds === 0) return state === "skipped" ? STEP_LOOKS.skipped.words : "";
    const outcome = state === "finished" ? result : STEP_LOOKS[state].words;
    return [time, rounds > 1 ? `${rounds} rounds` : outcome].filter(Boolean).join(" · ");
}

export function drawSegments(segments: Segment[], { ui: { Box }, isTerminal }: PanelContext) {
    return (
        <Box width="100%" gap={isTerminal ? 1 : "xs"}>
            {segments.map(({ color, share }, index) => (
                <Box
                    key={`segment-${index}`}
                    flexGrow={share}
                    height={isTerminal ? 1 : BAR_HEIGHT}
                    backgroundColor={color}
                />
            ))}
        </Box>
    );
}

interface Pressable {
    key: string;
    label: string;
    content: JSX.Element;
}

/**
 * Something to press that looks like text. A desktop marks it below the pointer, so the mark gets
 * space around the text. The margin takes that space back, which keeps the text in line with the rest.
 * The terminal keeps a column free beside a box, which the narrow lines have no room for.
 */
export function drawPressable(
    { key, label, content }: Pressable,
    onPress: () => Promise<unknown>,
    { ui: { Box, Button }, isTerminal }: PanelContext,
) {
    const { x, y } = PRESS_PADDING;
    if (isTerminal) {
        return (
            <Button key={key} label={label} plain onPress={onPress}>
                {content}
            </Button>
        );
    }
    return (
        <Box flexDirection="column" flexShrink={1} minWidth={0} marginX={-x} marginY={-y}>
            <Button key={key} label={label} plain onPress={onPress}>
                <Box paddingX={x} paddingY={y}>
                    {content}
                </Box>
            </Button>
        </Box>
    );
}

/** Fills a card up to its border, because a desktop marks all of it below the pointer. */
export function drawCardButton(
    { key, label, content }: Pressable,
    onPress: () => Promise<unknown>,
    context: PanelContext,
) {
    const { Box, Button } = context.ui;
    const { x, y } = cardPaddingOf(context);
    return (
        <Button key={key} label={label} plain onPress={onPress}>
            <Box
                width="100%"
                flexDirection="column"
                // The terminal already keeps a column free there within a button.
                paddingLeft={context.isTerminal ? 0 : x}
                paddingRight={x}
                paddingY={y}
            >
                {content}
            </Box>
        </Button>
    );
}

export function drawTitle(title: string, { ui: { Text } }: PanelContext) {
    return (
        <Text weight="semibold" wrap="truncate-end">
            {title}
        </Text>
    );
}
