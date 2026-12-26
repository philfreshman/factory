import { CheckIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";
import { useChange } from "@/app/change/change-context";
import { Conversation } from "@/app/change/conversation";
import { Decision } from "@/app/change/decision";
import { RequestForm } from "@/app/change/request-form";
import { InlineMarkdown } from "@/app/markdown";
import type { ChangeRequest, ChangeState } from "@/change-types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { sendAction } from "@/lib/change-client";
import type { ChangeAction } from "@/lib/change-client";

const OUTCOMES: Record<NonNullable<ChangeState["outcome"]>, string> = {
    kept: "Kept. The change isn't committed yet. Commit it before you start the next one.",
    discarded: "Discarded. The files are as they were before.",
};

/** The conversation with Claude Code about one change, below whatever page is open. */
export function ChangePanel() {
    const change = useChange();
    return change?.isOpen && change.state ? <OpenPanel state={change.state} /> : null;
}

function OpenPanel({ state }: { state: ChangeState }) {
    const change = useChange();
    useFocusWhileOpen(change?.input);
    const close = () => change?.updatePanel({ isOpen: false });
    const closeWithEscape = (event: KeyboardEvent<HTMLElement>) => {
        // React also passes on what happens in the menu and in the question, which are elsewhere.
        const isInside = event.currentTarget.contains(event.target as Node);
        if (event.key === "Escape" && isInside) {
            close();
        }
    };
    return (
        // Takes the room of an empty request from the page, so that it covers nothing at first. What
        // is longer grows over the page, because a graph fits itself anew when its room changes.
        // Beside a graph it goes on with the color of the canvas.
        <dialog
            open
            aria-label="Change in Claude Code"
            onKeyDown={closeWithEscape}
            className="relative z-20 m-0 h-48 w-full max-w-none shrink-0 bg-background p-0 text-foreground peer-has-[.bg-canvas]:bg-canvas"
        >
            <div className="absolute inset-x-3 bottom-3 mx-auto flex max-h-[75svh] max-w-2xl flex-col gap-2 rounded-2xl border border-composer-border bg-dock p-2 shadow-lg">
                <PanelContent state={state} onClose={close} />
            </div>
        </dialog>
    );
}

/**
 * Starts behind the text that is already there. Gives the focus back at the end, unless the person
 * has moved it to the page.
 */
function useFocusWhileOpen(input: RefObject<HTMLTextAreaElement | null> | undefined): void {
    useEffect(() => {
        const opener = document.activeElement;
        const textEnd = input?.current?.value.length ?? 0;
        input?.current?.setSelectionRange(textEnd, textEnd);
        input?.current?.focus();
        return () => {
            if (document.activeElement === document.body && opener instanceof HTMLElement) {
                opener.focus();
            }
        };
    }, [input]);
}

function PanelContent({ state, onClose }: { state: ChangeState; onClose: () => void }) {
    const [refusal, setRefusal] = useState<string | null>(null);
    const act = async (action: ChangeAction, request?: ChangeRequest): Promise<boolean> => {
        setRefusal(null);
        const reason = await sendAction(action, request);
        setRefusal(reason);
        return reason === null;
    };
    return (
        <>
            {state.status !== "idle" && <Conversation state={state} />}
            {state.outcome && (
                <Alert>
                    <CheckIcon />
                    <AlertDescription>{OUTCOMES[state.outcome]}</AlertDescription>
                </Alert>
            )}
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
                status={state.status}
                onSend={(request) => act("start", request)}
                onCancel={() => void act("cancel")}
                closeButton={
                    <Button variant="ghost" size="icon-xs" aria-label="Close" onClick={onClose}>
                        <XIcon />
                    </Button>
                }
            />
        </>
    );
}
