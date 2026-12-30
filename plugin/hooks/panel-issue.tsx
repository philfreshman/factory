// Draws one issue: its stages, what goes on now or what the human has to do, and its history.

import type { IssueView, RoundView, SliceView, Step, Task } from "../types/index.d.ts";
import {
    colorOfStep,
    DELIVER_COMMAND,
    describeStep,
    drawCard,
    drawPressable,
    drawSegments,
    drawTitle,
    gapOf,
    ISSUE_LOOKS,
    lineGapOf,
    type PanelContext,
    STEP_LOOKS,
} from "./panel-parts.tsx";
import { numberOfPullRequest } from "./progress.mjs";

/** From here on, the name of a stage and its time fit below its piece of the bar. */
const MIN_STAGE_COLUMNS = 11;
const STAGE_GAP_COLUMNS = 1;
const NAME_COLUMNS = 13;
/** The current slice looks like its issue. */
const SLICE_LOOKS = {
    merged: ISSUE_LOOKS.finished,
    later: ISSUE_LOOKS.queued,
} as const;
/** Such as `13:12 – 13:25`. */
const CLOCK_COLUMNS = 13;

export function drawIssue(issue: IssueView, columns: number, context: PanelContext) {
    const { Box } = context.ui;
    const { steps, task } = issue;
    const isPipeline = columns >= steps.length * MIN_STAGE_COLUMNS;
    return (
        <Box flexDirection="column" gap={gapOf(context)}>
            {drawIssueHead(issue, context)}
            {issue.slices.length > 0 && drawSlices(issue, context)}
            {steps.length > 0 &&
                (isPipeline ? drawPipeline(issue, context) : drawStageList(issue, context))}
            {task ? drawTask(task, issue, context) : drawNow(issue, context)}
            {drawHistory(issue, context)}
        </Box>
    );
}

function drawIssueHead(issue: IssueView, context: PanelContext) {
    const { Box, Link, Text } = context.ui;
    const { number, title, status, headline, detail, time, url, pr } = issue;
    return (
        <Box flexDirection="column" gap={lineGapOf(context)}>
            <Text size="heading" weight="semibold" wrap="truncate-end">
                #{number} {title}
            </Text>
            <Text color={ISSUE_LOOKS[status].color} tabular wrap="truncate-end">
                {[headline, detail, time].filter(Boolean).join(" · ")}
            </Text>
            <Box gap="md">
                <Link href={url} label="Issue ↗" />
                {pr && <Link href={pr} label={`Pull request #${numberOfPullRequest(pr)} ↗`} />}
            </Box>
        </Box>
    );
}

/** What a big issue is cut into. The stages below are the ones of the current slice. */
function drawSlices({ slices, status }: IssueView, context: PanelContext) {
    const { Box, Text } = context.ui;
    const merged = slices.filter(({ state }) => state === "merged").length;
    return (
        <Box flexDirection="column" gap={lineGapOf(context)}>
            <Box gap="sm">
                {drawTitle("Slices", context)}
                <Text dimColor tabular>
                    {`${merged} of ${slices.length} merged`}
                </Text>
            </Box>
            {slices.map((slice, index) => drawSlice(slice, index + 1, status, context))}
        </Box>
    );
}

function drawSlice(
    { title, state, pr }: SliceView,
    number: number,
    status: IssueView["status"],
    { ui: { Box, Link, Text } }: PanelContext,
) {
    const isCurrent = state === "current";
    const { symbol, color } = isCurrent ? ISSUE_LOOKS[status] : SLICE_LOOKS[state];
    return (
        <Box key={`slice-${number}`} width="100%" gap={1}>
            <Text color={color}>{symbol}</Text>
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Text
                    weight={isCurrent ? "semibold" : "regular"}
                    dimColor={state === "later"}
                    wrap="truncate-end"
                >
                    {`${number}. ${title}`}
                </Text>
            </Box>
            {pr && (
                <Box flexShrink={0}>
                    <Link href={pr} label={`#${numberOfPullRequest(pr)} ↗`} />
                </Box>
            )}
        </Box>
    );
}

/** The stages side by side. The name of one chooses it for the history. */
function drawPipeline(issue: IssueView, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { steps } = issue;
    return (
        <Box width="100%" gap={STAGE_GAP_COLUMNS}>
            {steps.map((step) => (
                <Box
                    key={`stage-box-${step.id}`}
                    // All start from nothing and grow alike, so they are equally wide.
                    width={0}
                    flexGrow={1}
                    flexDirection="column"
                    gap={lineGapOf(context)}
                >
                    {drawSegments([{ color: colorOfStep(step, issue), share: 1 }], context)}
                    {drawStageName(step, step.name, context)}
                    <Text size="footnote" dimColor tabular maxLines={2}>
                        {describeStep(step)}
                    </Text>
                </Box>
            ))}
        </Box>
    );
}

/** The stages one below the other, where they have no room side by side. */
function drawStageList(issue: IssueView, context: PanelContext) {
    const { Box, Text } = context.ui;
    return (
        <Box flexDirection="column" gap={lineGapOf(context)}>
            {issue.steps.map((step) => (
                <Box key={`stage-box-${step.id}`} gap={1}>
                    <Text color={colorOfStep(step, issue)}>{STEP_LOOKS[step.state].symbol}</Text>
                    <Box width={NAME_COLUMNS} flexShrink={0}>
                        {drawStageName(step, step.name, context)}
                    </Box>
                    <Text dimColor tabular wrap="truncate-end">
                        {describeStep(step)}
                    </Text>
                </Box>
            ))}
        </Box>
    );
}

function drawStageName({ id, rounds }: Step, name: string, context: PanelContext) {
    const { Box, Text } = context.ui;
    const isChosen = context.choices.stage === id;
    const content = (
        <Text
            weight={isChosen ? "bold" : "medium"}
            underline={isChosen}
            dimColor={rounds === 0}
            wrap="truncate-end"
        >
            {name}
        </Text>
    );
    const choose = () => context.choose({ stage: isChosen ? null : id });
    return (
        <Box>{drawPressable({ key: `stage-${id}`, label: name, content }, choose, context)}</Box>
    );
}

function drawTask(task: Task, issue: IssueView, context: PanelContext) {
    return drawCard(drawActions(task, issue, context), context, ISSUE_LOOKS[issue.status].color);
}

/** What the human has to do, and the ways to do it. */
export function drawActions(task: Task, { number }: IssueView, context: PanelContext) {
    const { Box, Button, Link, Text } = context.ui;
    return (
        <Box flexDirection="column" gap={context.isTerminal ? 0 : "sm"}>
            <Text>{task.text}</Text>
            <Box gap="md" alignItems="center">
                <Link href={task.url} label={task.action} />
                {task.isToContinue && (
                    <Button
                        key={`continue-${number}`}
                        label="Go on with it"
                        variant="primary"
                        onPress={() => context.draft(`${DELIVER_COMMAND}${number}`)}
                    />
                )}
            </Box>
        </Box>
    );
}

/** What goes on within the running stage, and why it runs again if it does. */
function drawNow({ activity, rounds }: IssueView, context: PanelContext) {
    const { Box, Text } = context.ui;
    if (!activity) return null;
    return (
        <Box flexDirection="column" gap={lineGapOf(context)}>
            {drawTitle(explainRound(rounds) ?? "Now", context)}
            <Text dimColor tabular>
                {activity}
            </Text>
        </Box>
    );
}

/** Such as `Why round 2: Review ended with "changes"`. */
function explainRound(rounds: RoundView[]): string | undefined {
    const [before, current] = rounds.slice(-2);
    if (!before?.result || !current || current.round < 2) return undefined;
    return `Why round ${current.round}: ${before.name} ended with "${before.result}"`;
}

/** All of it, without pages: a surface scrolls a panel that is longer than its window. */
function drawHistory(issue: IssueView, context: PanelContext) {
    const { Box, Button, Text } = context.ui;
    const { stage } = context.choices;
    const chosen = issue.steps.find(({ id }) => id === stage);
    // The newest first.
    const rounds = issue.rounds.filter((round) => !chosen || round.stage === stage).toReversed();
    return (
        <Box flexDirection="column" gap={lineGapOf(context)}>
            <Box justifyContent="space-between" alignItems="center" gap="sm">
                {drawTitle(chosen ? `History: ${chosen.name}` : "History", context)}
                {chosen && (
                    <Button
                        key="all-stages"
                        label="Show all stages"
                        onPress={() => context.choose({ stage: null })}
                    />
                )}
            </Box>
            {rounds.length === 0 && <Text dimColor>{describeEmpty(issue, chosen)}</Text>}
            {rounds.map((round) => drawRound(round, context))}
        </Box>
    );
}

function describeEmpty({ steps }: IssueView, chosen: Step | undefined) {
    if (chosen) return `${chosen.name} has not run for this issue.`;
    if (steps.length > 0) return "No stage has started yet.";
    return "Nothing yet. This issue starts when the ones before it are finished.";
}

function drawRound(round: RoundView, { ui: { Box, Text } }: PanelContext) {
    const { stage, start, name, from, to, result, time } = round;
    return (
        <Box key={`round-${stage}-${start}`} gap={1}>
            <Box width={CLOCK_COLUMNS} flexShrink={0}>
                <Text dimColor tabular>
                    {`${from} – ${to ?? "now"}`}
                </Text>
            </Box>
            <Box flexGrow={1}>
                <Text wrap="truncate-end">{[name, result].filter(Boolean).join(": ")}</Text>
            </Box>
            <Box flexShrink={0}>
                <Text dimColor tabular>
                    {time}
                </Text>
            </Box>
        </Box>
    );
}
