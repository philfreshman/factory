// Draws the panel of the mod `show-progress`: what needs the human first, then the current issue with
// its stages, then what comes next and what is done. The stages are a graph where one can be drawn, and
// a bar and a list elsewhere.

import type { Elements } from "claude-code";
import type { Graph, IssueStatus, IssueView, Step, Summary, View } from "../types/index.d.ts";
import { GRAPH_LAYOUT } from "./graph-layout.mjs";
import { drawGraph } from "./graph.mjs";

/** What the panel needs from the mod to draw and to react. */
export interface PanelContext {
    ui: Pick<Elements["desktop"], "Box" | "Button" | "Link" | "Text">;
    /** Missing where the graph can't be drawn, or not in the colors of the theme. */
    Svg?: Elements["desktop"]["Svg"];
    /** The terminal draws whole lines only, the others also parts of one. */
    isTerminal: boolean;
    unfolded: number[];
    toggle: (issue: number) => Promise<unknown>;
}

const SECTIONS: { title: string; statuses: IssueStatus[]; draw: typeof drawCard }[] = [
    { title: "NEEDS YOU", statuses: ["waiting"], draw: drawTask },
    { title: "STOPPED", statuses: ["stopped"], draw: drawTask },
    { title: "NOW", statuses: ["running", "paused"], draw: drawCurrent },
    { title: "NEXT", statuses: ["queued"], draw: drawQueued },
    { title: "DONE", statuses: ["finished"], draw: drawDone },
];

const TRACK_COLOR = "promptBorder";
const STEP_LOOKS = {
    finished: { symbol: "✓", color: "success", words: "" },
    running: { symbol: "●", color: "suggestion", words: "running" },
    paused: { symbol: "‖", color: "warning", words: "paused" },
    waiting: { symbol: "?", color: "warning", words: "waiting for you" },
    skipped: { symbol: "–", color: "subtle", words: "skipped" },
    ahead: { symbol: "○", color: TRACK_COLOR, words: "not reached" },
} as const;

/** The blueprint without a run, in which no stage was reached. */
const EMPTY_GRAPH: Graph = { steps: [], taken: {} };

const BAR_HEIGHT = 0.3;
const TERMINAL_BAR_HEIGHT = 1;
const NAME_HEIGHT = 1;

export function drawPanel(view: View | null, context: PanelContext) {
    const { Box, Text } = context.ui;
    if (!view || view.issues.length === 0) {
        return (
            <Box flexDirection="column" gap="lg">
                <Text dimColor>No run in this session.</Text>
                {drawStages(EMPTY_GRAPH, context)}
            </Box>
        );
    }
    return (
        <Box flexDirection="column" gap="lg">
            {drawSummary(view.summary, context)}
            {view.outerStage && <Text weight="semibold">{view.outerStage}</Text>}
            {view.graph && drawStages(view.graph, context)}
            {SECTIONS.map(({ title, statuses, draw }) => {
                const issues = view.issues.filter(({ status }) => statuses.includes(status));
                if (issues.length === 0) return null;
                return (
                    <Box key={title} flexDirection="column" gap="sm">
                        <Text size="caption" weight="semibold" dimColor>
                            {title}
                        </Text>
                        {issues.map((issue) => draw(issue, context))}
                    </Box>
                );
            })}
        </Box>
    );
}

function drawSummary(summary: Summary, { ui: { Box, Text }, isTerminal }: PanelContext) {
    const { alert, text, time, done, waiting, total } = summary;
    const height = isTerminal ? TERMINAL_BAR_HEIGHT : BAR_HEIGHT;
    const width = (count: number) => `${Math.round((count / total) * 100)}%`;
    return (
        <Box flexDirection="column" gap="xs">
            <Box justifyContent="space-between" gap="sm">
                <Text size="heading" weight="semibold">
                    {text}
                </Text>
                <Text dimColor tabular>
                    {time}
                </Text>
            </Box>
            <Box width="100%" height={height} backgroundColor={TRACK_COLOR}>
                {done > 0 && <Box width={width(done)} height={height} backgroundColor="success" />}
                {waiting > 0 && (
                    <Box width={width(waiting)} height={height} backgroundColor="warning" />
                )}
            </Box>
            {alert && <Text color="warning">{alert}</Text>}
        </Box>
    );
}

function drawTask(issue: IssueView, context: PanelContext) {
    const { Text } = context.ui;
    const color = issue.status === "stopped" ? "error" : "warning";
    return drawCard(issue, context, color, <Text color={color}>{issue.headline}</Text>);
}

function drawCurrent(issue: IssueView, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { status, headline, detail, time } = issue;
    const color = status === "paused" ? "warning" : "suggestion";
    return drawCard(
        issue,
        context,
        color,
        <Box flexDirection="column" gap="xs">
            <Box justifyContent="space-between" gap="sm">
                <Box gap="sm" alignItems="center">
                    <Text size="heading" weight="bold" color={color}>
                        {headline}
                    </Text>
                    {detail && (
                        <Text dimColor wrap="truncate-end">
                            {detail}
                        </Text>
                    )}
                </Box>
                {time && <Text tabular>{time}</Text>}
            </Box>
            {(issue.graph && drawStages(issue.graph, context, issue.number)) ??
                drawStageSummary(issue, context)}
        </Box>,
    );
}

/** The graph, or null where it can't be drawn. */
function drawStages(graph: Graph, { ui: { Box }, Svg }: PanelContext, issue?: number) {
    if (!Svg) return null;
    const { source, alt } = drawGraph(GRAPH_LAYOUT, graph, issue);
    return (
        <Box flexDirection="column" alignItems="center">
            <Svg source={source} alt={alt} />
        </Box>
    );
}

/** The bar of stages, and how long the finished ones took. */
function drawStageSummary(issue: IssueView, context: PanelContext) {
    if (issue.steps.length === 0) return null;
    const { Box, Text } = context.ui;
    const finished = issue.steps.filter(({ state }) => state === "finished");
    return (
        <Box flexDirection="column" gap="xs">
            {drawStageBar(issue, context)}
            {finished.length > 0 && (
                <Text size="footnote" dimColor>
                    {finished.map(({ name, time: spent }) => `✓ ${name} ${spent}`).join(" · ")}
                </Text>
            )}
        </Box>
    );
}

function drawQueued({ number, title, url }: IssueView, { ui: { Box, Link, Text } }: PanelContext) {
    return (
        <Box gap="sm">
            <Link href={url} label={`#${number}`} />
            <Text wrap="truncate-end">{title}</Text>
        </Box>
    );
}

function drawDone(issue: IssueView, context: PanelContext) {
    const { Box, Text } = context.ui;
    return (
        <Box flexDirection="column" gap="xs">
            <Box justifyContent="space-between" gap="sm">
                {drawToggle(issue, context, <Text color="success">✓</Text>)}
                <Box gap="sm" flexShrink={0}>
                    {issue.time && (
                        <Text dimColor tabular>
                            {issue.time}
                        </Text>
                    )}
                    {drawLinks(issue, context)}
                </Box>
            </Box>
            {drawUnfolded(issue, context)}
        </Box>
    );
}

/** An issue that stands out, with its stages below when the human unfolds it. */
function drawCard(
    issue: IssueView,
    context: PanelContext,
    color = "subtle",
    content?: JSX.Element,
) {
    const { Box, Text } = context.ui;
    // The current issue shows its stages anyway.
    const isFoldable = issue.steps.length > 0 && !["running", "paused"].includes(issue.status);
    return (
        <Box flexDirection="column" gap="sm" paddingX="md" borderStyle="round" borderColor={color}>
            <Box justifyContent="space-between" gap="sm">
                {isFoldable ? (
                    drawToggle(issue, context)
                ) : (
                    <Text weight="semibold" wrap="truncate-end">
                        #{issue.number} {issue.title}
                    </Text>
                )}
                {drawLinks(issue, context)}
            </Box>
            {content}
            {isFoldable && drawUnfolded(issue, context)}
        </Box>
    );
}

function drawLinks({ url, pr }: IssueView, { ui: { Box, Link } }: PanelContext) {
    return (
        <Box gap="sm" flexShrink={0}>
            <Link href={url} label="Issue ↗" />
            {pr && <Link href={pr} label="Pull request ↗" />}
        </Box>
    );
}

function drawToggle(issue: IssueView, context: PanelContext, mark?: JSX.Element) {
    const { Box, Button, Text } = context.ui;
    const { number, title } = issue;
    const isUnfolded = context.unfolded.includes(number);
    return (
        <Button
            key={`toggle-${number}`}
            label={`${isUnfolded ? "Hide" : "Show"} the stages of #${number} ${title}`}
            plain
            onPress={() => context.toggle(number)}
        >
            <Box gap="sm">
                <Text dimColor>{isUnfolded ? "▾" : "▸"}</Text>
                {mark}
                <Text weight="semibold" wrap="truncate-end">
                    #{number} {title}
                </Text>
            </Box>
        </Button>
    );
}

function drawUnfolded({ number, steps, graph }: IssueView, context: PanelContext) {
    if (!context.unfolded.includes(number)) return null;
    const { Box, Text } = context.ui;
    if (context.Svg && graph) return drawStages(graph, context, number);
    return (
        <Box flexDirection="column" paddingLeft="md">
            {steps.map((step) => {
                const { symbol, color } = STEP_LOOKS[step.state];
                const isVisited = step.rounds > 0;
                return (
                    <Box key={step.name} justifyContent="space-between" gap="sm">
                        <Box gap="sm">
                            <Text color={isVisited ? color : "inactive"}>{symbol}</Text>
                            <Text dimColor={!isVisited}>{step.name}</Text>
                        </Box>
                        <Text dimColor tabular>
                            {describeStep(step)}
                        </Text>
                    </Box>
                );
            })}
        </Box>
    );
}

/** One segment for each stage, below an empty line where the name of the one under the pointer shows. */
function drawStageBar(
    { number, steps }: IssueView,
    { ui: { Box, Text }, isTerminal }: PanelContext,
) {
    const height = isTerminal ? TERMINAL_BAR_HEIGHT : BAR_HEIGHT;
    return (
        <Box gap="xs" width="100%">
            {steps.map((step, index) => {
                // The names of the last ones would otherwise run out of the panel.
                const side = index < steps.length / 2 ? { left: 0 } : { right: 0 };
                return (
                    <Box
                        key={`stage-${number}-${step.name}`}
                        flexDirection="column"
                        flexGrow={1}
                        paddingBottom="xs"
                    >
                        <Box height={NAME_HEIGHT} />
                        <Box
                            width="100%"
                            height={height}
                            backgroundColor={STEP_LOOKS[step.state].color}
                        />
                        <Box
                            position="absolute"
                            top={0}
                            {...side}
                            display="none"
                            hover={{ display: "flex" }}
                            paddingX="xs"
                            backgroundColor="promptBorder"
                        >
                            <Text wrap="truncate-end">
                                {[step.name, describeStep(step)].filter(Boolean).join(": ")}
                            </Text>
                        </Box>
                    </Box>
                );
            })}
        </Box>
    );
}

function describeStep({ state, rounds, result, time }: Step) {
    return [STEP_LOOKS[state].words, result, rounds > 1 && `${rounds} rounds`, time]
        .filter(Boolean)
        .join(" · ");
}
