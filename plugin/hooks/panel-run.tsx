// Draws the run as a whole: its head, a bar with a piece for each issue, and a lane for each issue that
// is being worked on or needs the human.

import type { IssueView, Task, View } from "../types/index.d.ts";
import { drawActions } from "./panel-issue.tsx";
import {
    cardPaddingOf,
    colorOfStep,
    drawCardButton,
    drawPressable,
    drawSegments,
    findSelected,
    hasStatus,
    ISSUE_LOOKS,
    lineGapOf,
    type PanelContext,
    type Segment,
    showIssue,
    TRACK_COLOR,
} from "./panel-parts.tsx";

/** The colors of the bar in their order, by what the issues are doing. */
const PROGRESS: { color: string; isIn: (issue: IssueView) => boolean }[] = [
    { color: "success", isIn: hasStatus("finished") },
    { color: "suggestion", isIn: hasStatus("running", "paused") },
    { color: "warning", isIn: hasStatus("waiting", "stopped") },
    { color: TRACK_COLOR, isIn: hasStatus("queued") },
];
/** A piece of the bar and the space beside it. */
const COLUMNS_PER_PIECE = 2;
const LANE_GAP_COLUMNS = 2;
/**
 * With less room than for both, the title and the stages of a wide lane shrink in this proportion.
 * With more, only the title grows.
 */
const LANE_TITLE_COLUMNS = 56;
const LANE_STAGES_COLUMNS = 28;
const LANE_TIME_COLUMNS = 10;

export function drawHead(view: View, isWide: boolean, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { summary, repository, outerStage } = view;
    const { words, color } = describeState(view);
    return (
        <Box flexDirection="column">
            <Text size="heading" weight="semibold" wrap="truncate-end">
                {isWide ? repository : repository.split("/").at(-1)}
            </Text>
            <Box gap="sm">
                <Text color={color}>●</Text>
                <Text color={color}>{words}</Text>
                <Text dimColor tabular wrap="truncate-end">
                    {[summary.time, outerStage].filter(Boolean).join(" · ")}
                </Text>
            </Box>
        </Box>
    );
}

function describeState({ summary: { alert }, isEnded }: View) {
    if (alert) return { words: alert, color: "warning" };
    return isEnded ? { words: "Ended", color: "inactive" } : { words: "Running", color: "success" };
}

export function drawProgress(view: View, isWide: boolean, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { issues, summary } = view;
    const running = issues.filter(hasStatus("running", "paused")).length;
    const queued = issues.filter(hasStatus("queued")).length;
    const waiting = issues.find(hasStatus("waiting"));
    return (
        <Box flexDirection="column" gap={context.isTerminal ? 0 : "sm"}>
            {drawSegments(listPieces(issues, context.columns), context)}
            <Box gap="md" alignItems="center">
                <Text>{summary.progress}</Text>
                {isWide && running > 0 && <Text dimColor>{`${running} running`}</Text>}
                {summary.request &&
                    waiting &&
                    drawPressable(
                        {
                            key: "needs-you",
                            label: summary.request,
                            content: (
                                <Text color="warning" weight="semibold">
                                    {summary.request}
                                </Text>
                            ),
                        },
                        () => context.choose(showIssue(waiting.number)),
                        context,
                    )}
                {isWide && queued > 0 && <Text dimColor>{`${queued} queued`}</Text>}
            </Box>
        </Box>
    );
}

/** One piece for each issue, or one for each color if there are too many issues for that. */
export function listPieces(issues: IssueView[], columns: number): Segment[] {
    const groups = PROGRESS.map(({ color, isIn }) => ({
        color,
        share: issues.filter(isIn).length,
    }));
    if (issues.length * COLUMNS_PER_PIECE > columns) return groups.filter(({ share }) => share > 0);
    return groups.flatMap(({ color, share }) =>
        Array.from({ length: share }, () => ({ color, share: 1 })),
    );
}

/** The issues at work come first, because many others can wait for the human at the same time. */
export function drawLanes(view: View, isWide: boolean, context: PanelContext) {
    const { Box } = context.ui;
    const lanes = [
        ...view.issues.filter(hasStatus("running", "paused")),
        ...view.issues.filter(hasStatus("waiting", "stopped")),
    ];
    if (lanes.length === 0) return null;
    const selected = isWide ? findSelected(view.issues, context.choices) : undefined;
    return (
        <Box flexDirection="column" gap={context.isTerminal ? 0 : "sm"}>
            {lanes.map((issue) => (
                <Box
                    key={`lane-${issue.number}`}
                    width="100%"
                    flexDirection="column"
                    // Without it, a desktop adds its own padding to the one within the button.
                    padding={0}
                    borderStyle="round"
                    borderColor={issue === selected ? "suggestion" : TRACK_COLOR}
                >
                    {drawLane(issue, isWide, context)}
                    {!isWide && issue.task && drawLaneTask(issue.task, issue, context)}
                </Box>
            ))}
        </Box>
    );
}

function drawLane(issue: IssueView, isWide: boolean, context: PanelContext) {
    const { number, title } = issue;
    return drawCardButton(
        {
            key: `issue-${number}`,
            label: `#${number} ${title}: ${describeLane(issue)}`,
            content: drawLaneContent(issue, isWide, context),
        },
        () => context.choose(showIssue(number)),
        context,
    );
}

function describeLane({ headline, detail }: IssueView) {
    return [headline, detail].filter(Boolean).join(" · ");
}

function drawLaneContent(issue: IssueView, isWide: boolean, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { number, title, status, time } = issue;
    const words = describeLane(issue);
    const name = (
        <Text weight="semibold" wrap="truncate-end">
            #{number} {title}
        </Text>
    );
    if (!isWide) {
        return (
            <Box width="100%" flexDirection="column" gap={lineGapOf(context)}>
                {name}
                <Text color={ISSUE_LOOKS[status].color} tabular wrap="truncate-end">
                    {[words, time].filter(Boolean).join(" · ")}
                </Text>
                {drawStages(issue, context)}
            </Box>
        );
    }
    return (
        <Box width="100%" gap={LANE_GAP_COLUMNS} alignItems="center">
            <Box
                width={LANE_TITLE_COLUMNS}
                flexGrow={1}
                flexShrink={1}
                minWidth={0}
                flexDirection="column"
            >
                {name}
                <Text color={ISSUE_LOOKS[status].color} wrap="truncate-end">
                    {words}
                </Text>
            </Box>
            <Box width={LANE_STAGES_COLUMNS} flexShrink={1} minWidth={0}>
                {drawStages(issue, context)}
            </Box>
            <Box width={LANE_TIME_COLUMNS} flexShrink={0} justifyContent="flex-end">
                <Text dimColor tabular>
                    {time ?? ""}
                </Text>
            </Box>
        </Box>
    );
}

/** Below the button of the lane, because a button can't hold another one. */
function drawLaneTask(task: Task, issue: IssueView, context: PanelContext) {
    const { Box } = context.ui;
    const padding = cardPaddingOf(context);
    return (
        <Box flexDirection="column" paddingX={padding.x} paddingBottom={padding.y}>
            {drawActions(task, issue, context)}
        </Box>
    );
}

function drawStages(issue: IssueView, context: PanelContext) {
    // An issue has no stages yet while Clarify looks at it.
    if (issue.steps.length === 0) return null;
    const segments = issue.steps.map((step) => ({ color: colorOfStep(step, issue), share: 1 }));
    return drawSegments(segments, context);
}
