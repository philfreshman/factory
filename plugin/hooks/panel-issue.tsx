// Draws one issue: what the human has to do, and either a lane with the rounds of each stage and its
// logbook, or the way it takes through the blueprint.

import type { IssueView, RoundView, Step, Task, View } from "../types/index.d.ts";
import { drawBlueprint } from "./panel-blueprint.tsx";
import {
    colorOf,
    DELIVER_COMMAND,
    describeRound,
    drawBars,
    drawChoice,
    drawPager,
    drawPressable,
    gapOf,
    ISSUE_LOOKS,
    type PanelContext,
    STEP_LOOKS,
    takePage,
    TRACK_COLOR,
} from "./panel-parts.tsx";

const NAME_COLUMNS = 13;
const TIME_COLUMNS = 10;
const RESULT_COLUMNS = 12;
/** From here on, a lane has room for its result beside the bars. */
const COLUMNS_FOR_RESULTS = 64;
const CLOCK_COLUMNS = 5;
/** Lines above the logbook, apart from the lanes and the task. */
const HEAD_ROWS = 7;
const TASK_ROWS = 5;
const LOOK_ROWS = 1;
const MIN_LOG_ROWS = 3;
const PULL_REQUEST_NUMBER = /\d+$/;

interface LogEntry {
    key: string;
    clock: string;
    color: string;
    text: string;
    result?: string;
    time?: string;
}

export function drawIssue(
    issue: IssueView,
    view: View,
    { columns, rows }: { columns: number; rows: number },
    context: PanelContext,
) {
    const { Box, Text } = context.ui;
    const { number, title, status, headline, detail, time, steps, task } = issue;
    const canChooseLook = context.Svg !== undefined;
    const isBlueprint = canChooseLook && context.choices.look === "blueprint";
    const taken =
        HEAD_ROWS + steps.length + (task ? TASK_ROWS : 0) + (canChooseLook ? LOOK_ROWS : 0);
    return (
        <Box flexDirection="column" gap={gapOf(context)}>
            <Box flexDirection="column">
                <Text size="heading" weight="semibold" wrap="truncate-end">
                    #{number} {title}
                </Text>
                <Box gap="sm">
                    <Text color={ISSUE_LOOKS[status].color} weight="semibold">
                        {headline}
                    </Text>
                    <Text dimColor tabular wrap="truncate-end">
                        {[detail, time].filter(Boolean).join(" · ")}
                    </Text>
                </Box>
                {drawLinks(issue, context)}
            </Box>
            {task && drawTask(task, issue, context)}
            {canChooseLook && drawLooks(context)}
            {isBlueprint && drawBlueprint({ issue, view }, context)}
            {!isBlueprint && steps.length > 0 && drawLanes(issue, columns, context)}
            {!isBlueprint && drawLogbook(issue, Math.max(MIN_LOG_ROWS, rows - taken), context)}
        </Box>
    );
}

function drawLooks(context: PanelContext) {
    const { Box } = context.ui;
    const { look } = context.choices;
    return (
        <Box gap="md">
            {drawChoice(
                { key: "look-timeline", label: "Timeline", isChosen: look === "timeline" },
                { look: "timeline" },
                context,
            )}
            {drawChoice(
                { key: "look-blueprint", label: "Blueprint", isChosen: look === "blueprint" },
                { look: "blueprint" },
                context,
            )}
        </Box>
    );
}

function drawLinks({ url, pr }: IssueView, { ui: { Box, Link } }: PanelContext) {
    const number = PULL_REQUEST_NUMBER.exec(pr ?? "")?.[0];
    return (
        <Box gap="md">
            <Link href={url} label="Issue ↗" />
            {pr && <Link href={pr} label={`Pull request #${number} ↗`} />}
        </Box>
    );
}

function drawTask(task: Task, { number, status }: IssueView, context: PanelContext) {
    const { Box, Button, Link, Text } = context.ui;
    return (
        <Box
            flexDirection="column"
            gap="xs"
            paddingX="sm"
            borderStyle="round"
            borderColor={ISSUE_LOOKS[status].color}
        >
            <Text>{task.text}</Text>
            <Box gap="md" alignItems="center">
                <Link href={task.url} label={task.action} />
                {task.isToContinue && (
                    <Button
                        key="continue"
                        label="Go on with it"
                        onPress={() => context.draft(`${DELIVER_COMMAND}${number}`)}
                    />
                )}
            </Box>
        </Box>
    );
}

function drawLanes(issue: IssueView, columns: number, context: PanelContext) {
    const { Box } = context.ui;
    return (
        <Box flexDirection="column">
            {issue.steps.map((step) => drawLane(step, issue, columns, context))}
        </Box>
    );
}

/** A stage with its rounds on the time axis of the issue. Its name chooses it for the logbook. */
function drawLane(step: Step, { rounds }: IssueView, columns: number, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { symbol, color, words } = STEP_LOOKS[step.state];
    const isChosen = context.choices.stage === step.id;
    const isVisited = step.rounds > 0;
    const hasResults = columns >= COLUMNS_FOR_RESULTS;
    const barColumns =
        columns - NAME_COLUMNS - TIME_COLUMNS - (hasResults ? RESULT_COLUMNS + 1 : 0);
    const choose = () => context.choose({ stage: isChosen ? null : step.id, logPage: 0 });
    const content = (
        <Text>
            <Text color={color}>{symbol}</Text>{" "}
            <Text dimColor={!isVisited} weight={isChosen ? "semibold" : "regular"}>
                {step.name}
            </Text>
        </Text>
    );
    return (
        <Box key={`lane-${step.id}`} gap={1} backgroundColor={isChosen ? TRACK_COLOR : undefined}>
            <Box width={NAME_COLUMNS} flexShrink={0}>
                {drawPressable(
                    { key: `stage-${step.id}`, label: step.name, content },
                    choose,
                    context,
                )}
            </Box>
            <Box flexGrow={1}>
                {isVisited ? (
                    drawBars(listBars(step, rounds), axisOf(rounds), barColumns, context)
                ) : (
                    <Text dimColor>{words}</Text>
                )}
            </Box>
            {hasResults && isVisited && (
                <Box width={RESULT_COLUMNS} flexShrink={0}>
                    <Text dimColor wrap="truncate-end">
                        {step.state === "finished" ? (step.result ?? words) : words}
                    </Text>
                </Box>
            )}
            {isVisited && (
                <Box width={TIME_COLUMNS} flexShrink={0} justifyContent="flex-end">
                    <Text dimColor tabular>
                        {step.time ?? ""}
                    </Text>
                </Box>
            )}
        </Box>
    );
}

function listBars(step: Step, rounds: RoundView[]) {
    return rounds
        .filter(({ stage }) => stage === step.id)
        .map((round) => ({
            key: `bar-${step.id}-${round.start}`,
            start: round.start,
            end: round.end,
            color: colorOf(round.color),
            mark: step.rounds > 1 ? String(round.round) : undefined,
            hint: describeRound(round),
        }));
}

function axisOf(rounds: RoundView[]) {
    return {
        start: Math.min(...rounds.map(({ start }) => start)),
        end: Math.max(...rounds.map(({ end }) => end)),
    };
}

function drawLogbook(issue: IssueView, rows: number, context: PanelContext) {
    const { Box, Button, Text } = context.ui;
    const { stage, logPage } = context.choices;
    const chosen = issue.steps.find(({ id }) => id === stage);
    const entries = listEntries(issue.rounds.filter((round) => !chosen || round.stage === stage));
    const page = takePage(entries, logPage, rows);
    return (
        <Box flexDirection="column">
            <Box justifyContent="space-between" gap="sm">
                <Text size="caption" weight="semibold" dimColor>
                    {chosen ? `LOGBOOK: ${chosen.name}` : "LOGBOOK"}
                </Text>
                {chosen && (
                    <Button
                        key="all-stages"
                        label="Show all stages"
                        plain
                        onPress={() => context.choose({ stage: null, logPage: 0 })}
                    />
                )}
            </Box>
            {entries.length === 0 && <Text dimColor>{describeEmpty(issue, chosen)}</Text>}
            {page.shown.map((entry) => drawEntry(entry, context))}
            {drawPager(page, "logPage", context)}
        </Box>
    );
}

function describeEmpty({ steps }: IssueView, chosen: Step | undefined) {
    if (chosen) return `${chosen.name} has not run for this issue.`;
    if (steps.length > 0) return "No stage has started yet.";
    return "Nothing yet. This issue starts when the ones before it are finished.";
}

/** The newest first. */
function listEntries(rounds: RoundView[]): LogEntry[] {
    return rounds
        .flatMap(({ stage, name, color, from, to, result, time, start }) => {
            const entry = { color: colorOf(color) };
            const started = {
                ...entry,
                key: `start-${stage}-${start}`,
                clock: from,
                text: `${name} started`,
            };
            if (!to) return [started];
            const text = `${name} finished`;
            return [
                started,
                { ...entry, key: `end-${stage}-${start}`, clock: to, text, result, time },
            ];
        })
        .toReversed();
}

function drawEntry({ key, clock, color, text, result, time }: LogEntry, context: PanelContext) {
    const { Box, Text } = context.ui;
    return (
        <Box key={key} gap={1}>
            <Box width={CLOCK_COLUMNS} flexShrink={0}>
                <Text dimColor tabular>
                    {clock}
                </Text>
            </Box>
            <Text color={color}>■</Text>
            <Box flexGrow={1}>
                <Text wrap="truncate-end">{[text, result].filter(Boolean).join(": ")}</Text>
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
}
