// Draws the issues that nobody works on: the ones that come next, and the ones that are merged.

import type { IssueView, View } from "../types/index.d.ts";
import {
    DELIVER_COMMAND,
    drawCard,
    drawCardButton,
    drawPressable,
    drawTitle,
    gapOf,
    hasStatus,
    ISSUE_LOOKS,
    lineGapOf,
    type PanelContext,
    showIssue,
    TRACK_COLOR,
} from "./panel-parts.tsx";

const LISTS = {
    queue: { title: "Up next", empty: "No issues are queued." },
    merged: { title: "Merged", empty: "Nothing is merged yet." },
} as const;
type ListName = keyof typeof LISTS;

/** Both lists one below the other, for a wide panel. */
export function drawLists(view: View, context: PanelContext) {
    const { Box } = context.ui;
    return (
        <Box flexDirection="column" gap={gapOf(context)}>
            {drawList("queue", view, context)}
            {drawList("merged", view, context)}
        </Box>
    );
}

/** All of a list, without pages: a surface scrolls a panel that is longer than its window. */
export function drawList(name: ListName, view: View, context: PanelContext) {
    const { Box, Text } = context.ui;
    const issues = listIssues(name, view);
    return drawCard(
        <Box flexDirection="column" gap={lineGapOf(context)}>
            {drawListTitle(name, issues.length, context)}
            {issues.length === 0 && <Text dimColor>{LISTS[name].empty}</Text>}
            {issues.map((issue) => drawRow(issue, context))}
        </Box>,
        context,
    );
}

/** What comes next, and the way to what is merged, for a narrow panel. */
export function drawQueue(view: View, context: PanelContext) {
    const { Box } = context.ui;
    const merged = listIssues("merged", view).length;
    return (
        <Box flexDirection="column" gap={context.isTerminal ? 0 : "sm"}>
            {drawList("queue", view, context)}
            {merged > 0 && drawWayToMerged(merged, context)}
        </Box>
    );
}

/** The name of a list, how long it is, and for the queue the way to make it longer. */
function drawListTitle(name: ListName, count: number, context: PanelContext) {
    const { Box, Button, Text } = context.ui;
    return (
        <Box justifyContent="space-between" alignItems="center" gap="sm">
            <Box gap="sm">
                {drawTitle(LISTS[name].title, context)}
                <Text dimColor tabular>
                    {count}
                </Text>
            </Box>
            {name === "queue" && (
                <Button
                    key="add"
                    label="Add issues"
                    onPress={() => context.draft(DELIVER_COMMAND)}
                />
            )}
        </Box>
    );
}

function drawWayToMerged(count: number, context: PanelContext) {
    const { Box, Text } = context.ui;
    const label = `${count} merged`;
    const content = (
        <Box width="100%" justifyContent="space-between">
            <Text>{label}</Text>
            <Text dimColor>→</Text>
        </Box>
    );
    const open = () => context.choose({ tab: "merged" });
    return (
        // Without a padding of its own, a desktop adds one to that within the button.
        <Box
            width="100%"
            flexDirection="column"
            padding={0}
            borderStyle="round"
            borderColor={TRACK_COLOR}
        >
            {drawCardButton({ key: "all-merged", label, content }, open, context)}
        </Box>
    );
}

function listIssues(name: ListName, { issues }: View) {
    if (name === "queue") return issues.filter(hasStatus("queued"));
    // The view has the one that was merged last at the end.
    return issues.filter(hasStatus("finished")).toReversed();
}

function drawRow(issue: IssueView, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { number, title, detail, time, status } = issue;
    const { symbol, color } = ISSUE_LOOKS[status];
    const isSelected = context.choices.issue === number;
    const content = (
        <Box width="100%" gap="sm">
            <Text color={color}>{symbol}</Text>
            <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="column">
                <Text weight={isSelected ? "semibold" : "regular"} wrap="truncate-end">
                    #{number} {title}
                </Text>
                {detail && (
                    <Text size="footnote" dimColor wrap="truncate-end">
                        {detail}
                    </Text>
                )}
            </Box>
            {time && (
                <Box flexShrink={0}>
                    <Text dimColor tabular>
                        {time}
                    </Text>
                </Box>
            )}
        </Box>
    );
    const show = () => context.choose(showIssue(number));
    return (
        <Box key={`row-${number}`} width="100%" flexDirection="column">
            {drawPressable(
                { key: `issue-${number}`, label: `#${number} ${title}`, content },
                show,
                context,
            )}
        </Box>
    );
}
