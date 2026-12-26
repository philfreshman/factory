import { CheckIcon, CopyIcon, SparklesIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useChange } from "@/app/change/change-context";
import { Button } from "@/components/ui/button";

const CONFIRMATION_MS = 5000;

type Outcome = "none" | "copied" | "refused";

/** Opens the panel for a change. Without a server for that, it copies the start of a prompt. */
export function ChangeButton({ prompt }: { prompt: string }) {
    const change = useChange();
    if (!change) {
        // The outcome belongs to one prompt, so another prompt starts without one.
        return <CopyPrompt key={prompt} prompt={prompt} />;
    }
    return (
        <Button
            variant="outline"
            size="sm"
            onClick={() => change.updatePanel({ isOpen: true, about: prompt })}
        >
            <SparklesIcon data-icon="inline-start" />
            Change in Claude Code
        </Button>
    );
}

function CopyPrompt({ prompt }: { prompt: string }) {
    const [outcome, setOutcome] = useState<Outcome>("none");
    useEffect(() => {
        if (outcome !== "copied") {
            return;
        }
        const timer = setTimeout(() => setOutcome("none"), CONFIRMATION_MS);
        return () => clearTimeout(timer);
    }, [outcome]);
    const Icon = outcome === "copied" ? CheckIcon : CopyIcon;
    return (
        <div className="flex min-w-0 flex-col items-start gap-2">
            <Button variant="outline" size="sm" onClick={() => void copy(prompt).then(setOutcome)}>
                <Icon data-icon="inline-start" />
                Change in Claude Code
            </Button>
            <output className="block text-xs text-muted-foreground empty:hidden">
                {outcome === "copied" && "Prompt copied. Paste it in Claude Code and finish it."}
                {outcome === "refused" && <PromptToCopy prompt={prompt} />}
            </output>
        </div>
    );
}

async function copy(text: string): Promise<Outcome> {
    try {
        await navigator.clipboard.writeText(text);
        return "copied";
    } catch {
        return "refused";
    }
}

function PromptToCopy({ prompt }: { prompt: string }) {
    return (
        <>
            <p>The browser didn't allow copying. Copy this text by hand:</p>
            <p className="mt-1 font-mono wrap-anywhere text-foreground select-all">{prompt}</p>
        </>
    );
}
