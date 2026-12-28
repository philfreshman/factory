// Draws the panel of the mod `show-progress`. It fits its room: a wide one shows the queue beside the
// issue, a narrow one shows one of them, and long lists have pages.

import type { View } from "../types/index.d.ts";
import { drawBlueprint } from "./panel-blueprint.tsx";
import { drawIssue } from "./panel-issue.tsx";
import { drawChoice, findSelected, gapOf, type PanelContext, TRACK_COLOR } from "./panel-parts.tsx";
import { drawQueue } from "./panel-queue.tsx";
import { drawHead, drawRibbon } from "./panel-run.tsx";

const EMPTY_TEXT = "No run in this session.";
/** From here on, the queue and the issue have room beside each other. */
const COLUMNS_FOR_BOTH = 100;
const QUEUE_COLUMNS = 40;
const GAP_COLUMNS = 3;
/** Lines that the head, the axis of the run, the tabs or filters and the pages take. */
const HEAD_ROWS = 12;
/** How many of the lines that a surface reports one line of text takes there. */
const LINE_HEIGHT = 1.4;

export function drawPanel(view: View | null, context: PanelContext) {
    const { Box, Text } = context.ui;
    if (!view || view.issues.length === 0) {
        return (
            <Box flexDirection="column" gap={gapOf(context)}>
                <Text dimColor>{EMPTY_TEXT}</Text>
                {drawBlueprint({}, context)}
            </Box>
        );
    }
    const lines = Math.floor(context.rows / (context.isTerminal ? 1 : LINE_HEIGHT));
    const rows = lines - HEAD_ROWS;
    return (
        <Box flexDirection="column" gap={gapOf(context)}>
            {drawHead(view, context)}
            {drawRibbon(view, context)}
            {context.columns >= COLUMNS_FOR_BOTH
                ? drawBoth(view, rows, context)
                : drawTabs(view, rows, context)}
        </Box>
    );
}

function drawBoth(view: View, rows: number, context: PanelContext) {
    const { Box } = context.ui;
    const issue = findSelected(view.issues, context.choices);
    const columns = context.columns - QUEUE_COLUMNS - GAP_COLUMNS;
    return (
        <Box gap={GAP_COLUMNS}>
            <Box width={QUEUE_COLUMNS} flexShrink={0} flexDirection="column">
                {drawQueue(view, rows, context)}
            </Box>
            <Box width={columns} flexDirection="column">
                {issue && drawIssue(issue, view, { columns, rows }, context)}
            </Box>
        </Box>
    );
}

function drawTabs(view: View, rows: number, context: PanelContext) {
    const { Box } = context.ui;
    const { tab } = context.choices;
    const issue = findSelected(view.issues, context.choices);
    return (
        <Box flexDirection="column" gap={gapOf(context)}>
            <Box gap="md">
                {drawChoice(
                    { key: "tab-issue", label: "Issue", isChosen: tab === "issue" },
                    { tab: "issue" },
                    context,
                )}
                {drawChoice(
                    { key: "tab-queue", label: "Queue", isChosen: tab === "queue" },
                    { tab: "queue" },
                    context,
                )}
            </Box>
            {tab === "queue"
                ? drawQueue(view, rows, context)
                : issue && drawIssue(issue, view, { columns: context.columns, rows }, context)}
        </Box>
    );
}

/** The small form of the panel, where presses may not arrive. */
export function drawGlance(view: View | null, { ui: { Box, Text } }: PanelContext) {
    if (!view || view.issues.length === 0) return <Text dimColor>{EMPTY_TEXT}</Text>;
    const { summary, row } = view;
    const width = (count: number) => `${Math.round((count / summary.total) * 100)}%`;
    return (
        <Box flexDirection="column" gap="xs">
            <Text weight="semibold" wrap="truncate-end">
                {[summary.progress, summary.request].filter(Boolean).join(" · ")}
            </Text>
            <Box width="100%" height={0.3} backgroundColor={TRACK_COLOR}>
                <Box width={width(summary.done)} height={0.3} backgroundColor="success" />
                <Box width={width(summary.waiting)} height={0.3} backgroundColor="warning" />
            </Box>
            {row && (
                <Text dimColor wrap="truncate-end">
                    {row}
                </Text>
            )}
        </Box>
    );
}
