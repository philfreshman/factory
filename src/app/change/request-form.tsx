import { ArrowUpIcon, SquareIcon } from "lucide-react";
import { useId } from "react";
import type { KeyboardEvent, ReactNode, SubmitEvent } from "react";
import { useChange } from "@/app/change/change-context";
import { ModelMenu } from "@/app/change/model-menu";
import type { ChangeRequest, ChangeState } from "@/change-types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** How browsers mark a key that goes to an input method. */
const COMPOSING_KEY_CODE = 229;

interface RequestFormProps {
    status: ChangeState["status"];
    /** Tells whether the request was accepted. */
    onSend: (request: ChangeRequest) => Promise<boolean>;
    onCancel: () => void;
    closeButton: ReactNode;
}

/** Where the person writes, with the model below it. */
export function RequestForm({ status, onSend, onCancel, closeButton }: RequestFormProps) {
    const change = useChange();
    const id = useId();
    if (!change) {
        return null;
    }
    const { prompt, draft, model, effort, input, updatePanel } = change;
    const isRunning = status === "running";
    const request = draft.trim();
    const hasText = request !== "" && request !== prompt.trim();
    const canSend = !isRunning && hasText;
    const send = async (event: SubmitEvent) => {
        event.preventDefault();
        if (canSend && (await onSend({ request, model, effort }))) {
            updatePanel({ prompt: "", draft: "" });
        }
    };
    return (
        <form onSubmit={(event) => void send(event)} className="flex shrink-0 flex-col gap-1">
            <div className="flex items-center gap-2 pl-2">
                <label
                    htmlFor={id}
                    className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
                >
                    {labelFor(status)}
                </label>
                {closeButton}
            </div>
            <div className="flex flex-col rounded-xl border border-composer-border bg-composer focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
                <Textarea
                    ref={input}
                    id={id}
                    value={draft}
                    placeholder="Describe a change or ask a question"
                    onChange={(event) => updatePanel({ draft: event.target.value })}
                    onKeyDown={submitWithEnter}
                    className="max-h-60 resize-none border-0 bg-transparent px-3 pt-2.5 focus-visible:ring-0 dark:bg-transparent"
                />
                <div className="flex justify-end p-2 pt-0">
                    {isRunning ? (
                        <Button size="icon-sm" aria-label="Cancel" onClick={onCancel}>
                            <SquareIcon className="fill-current" />
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            size="icon-sm"
                            aria-label="Send"
                            title="Send (Enter). Shift + Enter starts a new line."
                            disabled={!canSend}
                        >
                            <ArrowUpIcon />
                        </Button>
                    )}
                </div>
            </div>
            <div className="flex justify-end">
                <ModelMenu model={model} effort={effort} onChange={updatePanel} />
            </div>
        </form>
    );
}

function labelFor(status: ChangeState["status"]): string {
    return status === "idle" ? "What should change in the factory?" : "Answer, or ask for more";
}

/** Shift and Enter make a new line, as in other chats. */
function submitWithEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key !== "Enter" || event.shiftKey) {
        return;
    }
    event.preventDefault();
    // Enter also confirms a composed character, such as in Japanese. Safari tells only the code.
    const isComposing = event.nativeEvent.isComposing || event.keyCode === COMPOSING_KEY_CODE;
    if (!isComposing && !event.repeat) {
        event.currentTarget.form?.requestSubmit();
    }
}
