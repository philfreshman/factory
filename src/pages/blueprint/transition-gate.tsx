import { HandIcon } from "lucide-react";
import { useFactory } from "@/app/factory-context";
import { InlineMarkdown } from "@/app/markdown";
import { transitionLabel } from "@/lib/queries";
import type { Transition } from "@/types";

/** What a human decides before the transition is taken. */
export function TransitionGate({ transition }: { transition: Transition }) {
    const factory = useFactory();
    return (
        <div className="flex gap-2">
            <HandIcon className="mt-0.5 size-4 shrink-0 text-gate" aria-hidden />
            <div>
                <p>
                    <InlineMarkdown text={transition.gate ?? ""} />
                </p>
                <p className="text-xs text-muted-foreground">
                    Before {transitionLabel(factory, transition)}
                </p>
            </div>
        </div>
    );
}
