import { FileDiffIcon } from "lucide-react";
import { useChange } from "@/app/change/change-context";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** Leads back to a change that isn't decided yet, from every page. */
export function ChangeStatusButton() {
    const change = useChange();
    if (!change?.state || change.state.status === "idle") {
        return null;
    }
    const isRunning = change.state.status === "running";
    return (
        <Button variant="outline" size="sm" onClick={() => change.updatePanel({ isOpen: true })}>
            {isRunning ? (
                <Spinner data-icon="inline-start" role="presentation" aria-label={undefined} />
            ) : (
                <FileDiffIcon data-icon="inline-start" />
            )}
            {isRunning ? "Claude Code works" : "Review the change"}
        </Button>
    );
}
