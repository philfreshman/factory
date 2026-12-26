import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, RefObject, SubmitEvent } from "react";
import { useChange } from "@/app/change/change-context";
import { Conversation } from "@/app/change/conversation";
import { Decision } from "@/app/change/decision";
import { InlineMarkdown } from "@/app/markdown";
import type { ChangeState } from "@/change-types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { sendAction } from "@/lib/change-client";
import type { ChangeAction } from "@/lib/change-client";

const OUTCOMES: Record<NonNullable<ChangeState["outcome"]>, string> = {
    kept: "Kept. The change isn't committed yet. Commit it before you start the next one.",
    discarded: "Discarded. The files are as they were before.",
};

/** The conversation with Claude Code about one change, over whatever page is open. */
export function ChangePanel() {
    const change = useChange();
    const input = useRef<HTMLTextAreaElement>(null);
    const updatePanel = change?.updatePanel;
    useEffect(() => {
        // A link in an answer leads to a page that the panel would cover.
        const close = () => updatePanel?.({ isOpen: false });
        window.addEventListener("hashchange", close);
        return () => window.removeEventListener("hashchange", close);
    }, [updatePanel]);
    if (!change) {
        return null;
    }
    return (
        <Sheet open={change.isOpen} onOpenChange={(isOpen) => change.updatePanel({ isOpen })}>
            <SheetContent
                initialFocus={input}
                className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
            >
                <SheetHeader className="border-b pr-14">
                    <SheetTitle>Change in Claude Code</SheetTitle>
                    <SheetDescription>
                        Claude Code edits the files. You see what changed, and keep or discard it.
                    </SheetDescription>
                </SheetHeader>
                {change.state && <PanelContent state={change.state} input={input} />}
            </SheetContent>
        </Sheet>
    );
}

interface PanelContentProps {
    state: ChangeState;
    input: RefObject<HTMLTextAreaElement | null>;
}

function PanelContent({ state, input }: PanelContentProps) {
    const [refusal, setRefusal] = useState<string | null>(null);
    const act = async (action: ChangeAction, request?: string): Promise<boolean> => {
        setRefusal(null);
        const reason = await sendAction(action, request === undefined ? undefined : { request });
        setRefusal(reason);
        return reason === null;
    };
    return (
        <>
            {state.status === "idle" ? (
                <div className="flex-1 p-4">{state.outcome && <Outcome state={state} />}</div>
            ) : (
                <Conversation state={state} />
            )}
            <SheetFooter className="gap-3 border-t">
                {refusal !== null && (
                    <Alert variant="destructive">
                        <TriangleAlertIcon />
                        <AlertDescription>
                            <InlineMarkdown text={refusal} />
                        </AlertDescription>
                    </Alert>
                )}
                {state.status === "review" && (
                    <Decision
                        hasChanges={state.diff !== ""}
                        onKeep={() => void act("keep")}
                        onDiscard={() => void act("discard")}
                    />
                )}
                <RequestForm
                    input={input}
                    status={state.status}
                    onSend={(request) => act("start", request)}
                    onCancel={() => void act("cancel")}
                />
            </SheetFooter>
        </>
    );
}

function Outcome({ state: { outcome } }: { state: ChangeState }) {
    return (
        outcome && (
            <Alert>
                <CheckIcon />
                <AlertDescription>{OUTCOMES[outcome]}</AlertDescription>
            </Alert>
        )
    );
}

interface RequestFormProps {
    input: RefObject<HTMLTextAreaElement | null>;
    status: ChangeState["status"];
    /** Tells whether the request was accepted. */
    onSend: (request: string) => Promise<boolean>;
    onCancel: () => void;
}

function RequestForm({ input, status, onSend, onCancel }: RequestFormProps) {
    const change = useChange();
    const id = useId();
    if (!change) {
        return null;
    }
    const { about, draft, updatePanel } = change;
    const isRunning = status === "running";
    const canSend = !isRunning && draft.trim() !== "";
    const send = async (event: SubmitEvent) => {
        event.preventDefault();
        if (canSend && (await onSend(about + draft.trim()))) {
            updatePanel({ about: "", draft: "" });
        }
    };
    return (
        <form onSubmit={(event) => void send(event)} className="flex flex-col gap-2">
            <label htmlFor={id} className="text-sm text-muted-foreground">
                <InlineMarkdown text={about.trim() || defaultLabel(status)} hasLinks={false} />
            </label>
            <Textarea
                ref={input}
                id={id}
                value={draft}
                onChange={(event) => updatePanel({ draft: event.target.value })}
                onKeyDown={submitWithShortcut}
                className="max-h-60"
            />
            <div className="flex justify-end gap-2">
                {isRunning && (
                    <Button variant="outline" onClick={onCancel}>
                        Cancel
                    </Button>
                )}
                <Button type="submit" disabled={!canSend}>
                    Send
                </Button>
            </div>
        </form>
    );
}

function defaultLabel(status: ChangeState["status"]): string {
    return status === "idle" ? "What should change in the factory?" : "Answer, or ask for more";
}

/** Enter alone makes a new line, as a request can have several. */
function submitWithShortcut(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
    }
}
