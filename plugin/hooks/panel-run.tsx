// Draws the run as a whole: its head with what holds it up, and every stage of it on one time axis.

import type { IssueView, RoundView, View } from "../types/index.d.ts";
import {
    colorOf,
    DELIVER_COMMAND,
    describeRound,
    drawBars,
    drawChoice,
    findSelected,
    FULL_WIDTH,
    type PanelContext,
    placeOnAxis,
} from "./panel-parts.tsx";

interface Block {
    issue: IssueView;
    start: number;
    end: number;
}

export function drawHead(view: View, context: PanelContext) {
    const { Box, Button, Text } = context.ui;
    const { summary, repository, outerStage } = view;
    const { words, color } = describeState(view);
    return (
        <Box flexDirection="column">
            <Box justifyContent="space-between" gap="sm">
                <Box gap="sm">
                    <Text color={color}>●</Text>
                    <Text weight="semibold">{words}</Text>
                    <Text dimColor tabular>
                        {summary.time}
                    </Text>
                    <Text dimColor wrap="truncate-end">
                        {outerStage ?? repository}
                    </Text>
                </Box>
                <Button
                    key="size"
                    label={context.isFull ? "Dock" : "Expand"}
                    plain
                    onPress={() => context.setFull(!context.isFull)}
                />
            </Box>
            <Box gap="md" alignItems="center">
                <Text>{summary.progress}</Text>
                {summary.request && (
                    <Button
                        key="needs-you"
                        label={summary.request}
                        plain
                        onPress={() =>
                            context.choose({ filter: "you", queuePage: null, tab: "queue" })
                        }
                    >
                        <Text color="warning" weight="semibold">
                            {summary.request}
                        </Text>
                    </Button>
                )}
                <Button
                    key="add"
                    label="Add issues"
                    plain
                    onPress={() => context.draft(DELIVER_COMMAND)}
                />
            </Box>
        </Box>
    );
}

function describeState({ summary: { alert }, isEnded }: View) {
    if (alert) return { words: alert, color: "warning" };
    return isEnded ? { words: "Ended", color: "inactive" } : { words: "Running", color: "success" };
}

export function drawRibbon(view: View, context: PanelContext) {
    const { Box } = context.ui;
    const bars = [
        ...view.outerRounds.map((round) => toBar(round)),
        ...view.issues.flatMap((issue) => issue.rounds.map((round) => toBar(round, issue))),
    ].toSorted((a, b) => a.start - b.start);
    if (bars.length === 0) return null;
    return (
        // The hints show on an empty line above the bars.
        <Box flexDirection="column" paddingTop={1}>
            {drawBars(bars, view, context.columns, context)}
            {drawLabels(view, context)}
            {drawTicks(view, context)}
        </Box>
    );
}

function toBar(round: RoundView, issue?: IssueView) {
    const hint = describeRound(round);
    return {
        key: `run-${issue?.number ?? "outer"}-${round.stage}-${round.start}`,
        start: round.start,
        end: round.end,
        color: colorOf(round.color),
        hint: issue ? `#${issue.number} ${hint}` : hint,
    };
}

/** The numbers of the issues below their bars, to choose one. Those that don't fit are in the queue. */
function drawLabels(view: View, context: PanelContext) {
    const { Box } = context.ui;
    const selected = findSelected(view.issues, context.choices)?.number;
    return (
        <Box width="100%" height={1}>
            {placeOnAxis(listBlocks(view), view).map(({ span: { issue }, skip, width }) => {
                const label = `#${issue.number}`;
                const isChosen = issue.number === selected;
                const fits = (width * context.columns) / FULL_WIDTH > label.length;
                const choices = {
                    issue: issue.number,
                    stage: null,
                    logPage: 0,
                    tab: "issue",
                } as const;
                return (
                    <Box key={`label-${issue.number}`} width={`${skip + width}%`} flexShrink={0}>
                        <Box width={`${Math.round((skip / (skip + width || 1)) * FULL_WIDTH)}%`} />
                        {fits &&
                            drawChoice({ key: `run-${label}`, label, isChosen }, choices, context)}
                    </Box>
                );
            })}
        </Box>
    );
}

function listBlocks({ issues }: View): Block[] {
    return issues
        .flatMap((issue) => {
            const [first] = issue.rounds;
            const last = issue.rounds.at(-1);
            return first && last ? [{ issue, start: first.start, end: last.end }] : [];
        })
        .toSorted((a, b) => a.start - b.start);
}

function drawTicks(view: View, { ui: { Box, Text } }: PanelContext) {
    const ticks = view.ticks.map(({ time, label }) => ({ start: time, end: time, label }));
    let at = 0;
    return (
        <Box width="100%" height={1}>
            {placeOnAxis(ticks, view).map(({ span: { label }, skip }, index, all) => {
                at += skip;
                const next = all[index + 1];
                // A time takes the room up to the next one.
                const width = next ? next.skip + 1 : FULL_WIDTH - at;
                const lead = index === 0 ? skip : 0;
                return [
                    lead > 0 && <Box key="lead" width={`${lead}%`} flexShrink={0} />,
                    <Box key={label} width={`${width}%`} flexShrink={index === 0 ? 0 : 1}>
                        <Text size="footnote" dimColor tabular wrap="clip">
                            {label}
                        </Text>
                    </Box>,
                ];
            })}
        </Box>
    );
}
