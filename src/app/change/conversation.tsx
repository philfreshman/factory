import { TriangleAlertIcon, WrenchIcon } from "lucide-react";
import { DiffView } from "@/app/change/diff-view";
import { useFactory } from "@/app/factory-context";
import { InlineMarkdown, Markdown } from "@/app/markdown";
import type { ChangeEntry, ChangeState } from "@/change-types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker";
import {
    MessageScroller,
    MessageScrollerButton,
    MessageScrollerContent,
    MessageScrollerItem,
    MessageScrollerProvider,
    MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Spinner } from "@/components/ui/spinner";

/** What was said and done so far, and at its end what changed. */
export function Conversation({ state: { status, entries, diff } }: { state: ChangeState }) {
    return (
        <MessageScrollerProvider autoScroll>
            <MessageScroller className="flex-1">
                <MessageScrollerViewport>
                    <MessageScrollerContent className="gap-4 p-4">
                        {groupSteps(entries).map((group, index) => (
                            // Entries are only added at the end.
                            // oxlint-disable-next-line react/no-array-index-key
                            <MessageScrollerItem key={index} messageId={String(index)}>
                                <EntryGroup entries={group} />
                            </MessageScrollerItem>
                        ))}
                        {status === "running" && (
                            <MessageScrollerItem messageId="running">
                                <Marker>
                                    <MarkerIcon>
                                        <Spinner />
                                    </MarkerIcon>
                                    <MarkerContent>Claude Code works</MarkerContent>
                                </Marker>
                            </MessageScrollerItem>
                        )}
                        {status === "review" && (
                            <MessageScrollerItem messageId="diff">
                                {diff === "" ? (
                                    <Marker variant="separator">
                                        <MarkerContent>No file changed</MarkerContent>
                                    </Marker>
                                ) : (
                                    <DiffView diff={diff} />
                                )}
                            </MessageScrollerItem>
                        )}
                    </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
            </MessageScroller>
        </MessageScrollerProvider>
    );
}

/** Steps that follow each other belong together. */
function groupSteps(entries: ChangeEntry[]): ChangeEntry[][] {
    const groups: ChangeEntry[][] = [];
    for (const entry of entries) {
        const group = groups.at(-1);
        if (group && entry.kind === "step" && group[0]?.kind === "step") {
            group.push(entry);
        } else {
            groups.push([entry]);
        }
    }
    return groups;
}

function EntryGroup({ entries }: { entries: ChangeEntry[] }) {
    const factory = useFactory();
    const [entry] = entries;
    switch (entry?.kind) {
        case "request":
            return (
                <Bubble align="end" variant="secondary" className="ml-auto">
                    <BubbleContent className="whitespace-pre-wrap">{entry.text}</BubbleContent>
                </Bubble>
            );
        case "answer":
            return <Markdown text={entry.text} fromPath={factory.blueprintPath} />;
        case "step":
            return <Steps entries={entries} />;
        case "problem":
            return (
                <Alert variant="destructive">
                    <TriangleAlertIcon />
                    <AlertDescription>
                        <InlineMarkdown text={entry.text} />
                    </AlertDescription>
                </Alert>
            );
        case undefined:
            return null;
    }
}

function Steps({ entries }: { entries: ChangeEntry[] }) {
    return (
        <ul aria-label="Steps" className="flex flex-col gap-1">
            {entries.map(({ text }, index) => (
                // Entries are only added at the end, and two can be equal.
                // oxlint-disable-next-line react/no-array-index-key
                <li key={index}>
                    <Marker>
                        <MarkerIcon>
                            <WrenchIcon />
                        </MarkerIcon>
                        <MarkerContent className="truncate font-mono text-xs" title={text}>
                            {text}
                        </MarkerContent>
                    </Marker>
                </li>
            ))}
        </ul>
    );
}
