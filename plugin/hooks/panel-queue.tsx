// Draws the queue of a run: what needs the human first, then what runs, comes next and is done.

import type { IssueStatus, IssueView, QueueFilter, View } from "../types/index.d.ts";
import {
    drawChoice,
    drawPager,
    findSelected,
    ISSUE_LOOKS,
    type PanelContext,
    takePage,
    TRACK_COLOR,
} from "./panel-parts.tsx";

const SECTIONS: { title: string; filter: QueueFilter; statuses: IssueStatus[] }[] = [
    { title: "NEEDS YOU", filter: "you", statuses: ["waiting", "stopped"] },
    { title: "NOW", filter: "all", statuses: ["running", "paused"] },
    { title: "NEXT", filter: "next", statuses: ["queued"] },
    { title: "DONE", filter: "done", statuses: ["finished"] },
];
const FILTERS: { filter: QueueFilter; label: string }[] = [
    { filter: "all", label: "All" },
    { filter: "you", label: "Needs you" },
    { filter: "next", label: "Next" },
    { filter: "done", label: "Done" },
];
/** Lines that an issue and the title of a section take. */
const ISSUE_ROWS = 2;
const TITLE_ROWS = 1;
/** Fewer would be no list anymore, so a very low panel scrolls instead. */
const MIN_ISSUES = 2;

type Section = (typeof SECTIONS)[number];

export function drawQueue(view: View, rows: number, context: PanelContext) {
    const { Box, Text } = context.ui;
    const { filter, queuePage } = context.choices;
    const sections = SECTIONS.filter((one) => filter === "all" || one.filter === filter);
    const entries = sections.flatMap((section) =>
        listIssues(view, section).map((issue) => ({ section, issue })),
    );
    const size = Math.max(
        MIN_ISSUES,
        Math.floor((rows - sections.length * TITLE_ROWS) / ISSUE_ROWS),
    );
    const page = takePage(entries, queuePage, size);
    return (
        <Box flexDirection="column" gap="xs">
            {drawFilters(view, context)}
            {entries.length === 0 && <Text dimColor>No issues here.</Text>}
            {sections.map((section) => {
                const issues = page.shown.filter((entry) => entry.section === section);
                if (issues.length === 0) return null;
                return (
                    <Box key={section.title} flexDirection="column">
                        <Text size="caption" weight="semibold" dimColor>
                            {section.title}
                        </Text>
                        {issues.map(({ issue }) => drawRow(issue, view, context))}
                    </Box>
                );
            })}
            {drawPager(page, "queuePage", context)}
        </Box>
    );
}

function listIssues({ issues }: View, { statuses }: Section) {
    return issues.filter(({ status }) => statuses.includes(status));
}

function drawFilters(view: View, context: PanelContext) {
    const { Box } = context.ui;
    return (
        <Box gap="sm">
            {FILTERS.map(({ filter, label }) => {
                const sections = SECTIONS.filter(
                    (one) => filter === "all" || one.filter === filter,
                );
                const count = sections.flatMap((section) => listIssues(view, section)).length;
                const isChosen = context.choices.filter === filter;
                return drawChoice(
                    { key: `filter-${filter}`, label: `${label} ${count}`, isChosen },
                    { filter, queuePage: 0 },
                    context,
                );
            })}
        </Box>
    );
}

function drawRow(issue: IssueView, view: View, context: PanelContext) {
    const { Box, Button, Text } = context.ui;
    const { number, title, headline, detail, time, status } = issue;
    const { symbol, color } = ISSUE_LOOKS[status];
    const isSelected = findSelected(view.issues, context.choices)?.number === number;
    const line = status === "queued" ? (detail ?? headline) : [headline, detail].filter(Boolean);
    const select = () => context.choose({ issue: number, stage: null, logPage: 0, tab: "issue" });
    return (
        <Box
            key={`row-${number}`}
            width="100%"
            backgroundColor={isSelected ? TRACK_COLOR : undefined}
        >
            <Button
                key={`issue-${number}`}
                label={`Show #${number} ${title}`}
                plain
                onPress={select}
            >
                <Box flexDirection="column">
                    <Box gap="sm">
                        <Text color={color}>{symbol}</Text>
                        <Text weight="semibold" wrap="truncate-end">
                            #{number} {title}
                        </Text>
                    </Box>
                    <Text size="footnote" dimColor wrap="truncate-end">
                        {[line, time].flat().filter(Boolean).join(" · ")}
                    </Text>
                </Box>
            </Button>
        </Box>
    );
}
