// Draws the panel of the mod `show-progress`. It fits its room: a wide one shows the lanes, one issue
// and the lists beside each other, a narrow one shows the lanes and opens the rest in their place.

import type { View } from "../types/index.d.ts";
import { drawIssue } from "./panel-issue.tsx";
import {
    CARD_COLUMNS,
    drawCard,
    drawSegments,
    findSelected,
    gapOf,
    type PanelContext,
} from "./panel-parts.tsx";
import { drawList, drawLists, drawQueue } from "./panel-queue.tsx";
import { drawHead, drawLanes, drawProgress, listPieces } from "./panel-run.tsx";

const EMPTY_TEXT = "No run in this session.";
/** From here on, the lists have room beside the lanes and the issue. */
const COLUMNS_FOR_BOTH = 100;
const LISTS_COLUMNS = 38;
const GAP_COLUMNS = 3;
export function drawPanel(view: View | null, context: PanelContext) {
    const { Box, Text } = context.ui;
    if (!view || view.issues.length === 0) return <Text dimColor>{EMPTY_TEXT}</Text>;
    const isWide = context.columns >= COLUMNS_FOR_BOTH;
    return (
        <Box width="100%" flexDirection="column" gap={gapOf(context)}>
            {drawHead(view, isWide, context)}
            {drawProgress(view, isWide, context)}
            {isWide ? drawWide(view, context) : drawNarrow(view, context)}
        </Box>
    );
}

function drawWide(view: View, context: PanelContext) {
    const { Box } = context.ui;
    const issue = findSelected(view.issues, context.choices);
    const columns = context.columns - LISTS_COLUMNS - GAP_COLUMNS;
    return (
        <Box width="100%" gap={GAP_COLUMNS}>
            <Box
                width="100%"
                flexShrink={1}
                minWidth={0}
                flexDirection="column"
                gap={gapOf(context)}
            >
                {drawLanes(view, true, context)}
                {issue && drawCard(drawIssue(issue, columns - CARD_COLUMNS, context), context)}
            </Box>
            <Box width={LISTS_COLUMNS} flexShrink={0} flexDirection="column">
                {drawLists(view, context)}
            </Box>
        </Box>
    );
}

function drawNarrow(view: View, context: PanelContext) {
    const { Box, Button } = context.ui;
    const { columns, choices } = context;
    if (choices.tab === "run") {
        return (
            <Box flexDirection="column" gap={gapOf(context)}>
                {drawLanes(view, false, context)}
                {drawQueue(view, context)}
            </Box>
        );
    }
    const issue = findSelected(view.issues, choices);
    return (
        <Box flexDirection="column" gap={gapOf(context)}>
            <Box>
                <Button
                    key="overview"
                    label="← Overview"
                    onPress={() => context.choose({ tab: "run", issue: null, stage: null })}
                />
            </Box>
            {choices.tab === "issue"
                ? issue && drawIssue(issue, columns, context)
                : drawList(choices.tab, view, context)}
        </Box>
    );
}

/** The small form of the panel, where presses may not arrive. */
export function drawGlance(view: View | null, context: PanelContext) {
    const { Box, Text } = context.ui;
    if (!view || view.issues.length === 0) return <Text dimColor>{EMPTY_TEXT}</Text>;
    const { summary, row, issues } = view;
    return (
        <Box flexDirection="column" gap="xs">
            <Text weight="semibold" wrap="truncate-end">
                {[summary.progress, summary.request].filter(Boolean).join(" · ")}
            </Text>
            {drawSegments(listPieces(issues, context.columns), context)}
            {row && (
                <Text dimColor wrap="truncate-end">
                    {row}
                </Text>
            )}
        </Box>
    );
}
