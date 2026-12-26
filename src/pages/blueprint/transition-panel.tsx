import { MoveRightIcon } from "lucide-react";
import { ChangeButton } from "@/app/change/change-button";
import { useFactory } from "@/app/factory-context";
import { StageLink } from "@/app/factory-links";
import { InlineMarkdown } from "@/app/markdown";
import { PanelSection, SidePanel } from "@/app/side-panel";
import { useBlueprintAddress } from "@/app/use-route";
import { transitionPrompt } from "@/lib/prompts";
import { findStage, transitionLabel } from "@/lib/queries";
import type { Transition } from "@/types";

export function TransitionPanel({ transition }: { transition: Transition }) {
    const factory = useFactory();
    const addressFor = useBlueprintAddress();
    const { from, to, when, gate, limit } = transition;
    return (
        <SidePanel
            title={transitionLabel(factory, transition)}
            icon={MoveRightIcon}
            back={{ label: "Overview", address: addressFor(null) }}
            footer={<ChangeButton prompt={transitionPrompt(factory, transition)} />}
        >
            {when !== "" && (
                <PanelSection title="Taken when">
                    <p>
                        <InlineMarkdown text={when} />
                    </p>
                </PanelSection>
            )}
            {gate !== undefined && (
                <PanelSection title="Gate">
                    <p>
                        <InlineMarkdown text={gate} />
                    </p>
                </PanelSection>
            )}
            {limit !== undefined && (
                <PanelSection title="Limit">
                    <p>{limitInWords(limit)}</p>
                </PanelSection>
            )}
            <StageSection title="From" id={from} />
            <StageSection title="To" id={to} />
        </SidePanel>
    );
}

function limitInWords(limit: number): string {
    return `At most ${limit === 1 ? "once" : `${limit} times`} in one run.`;
}

function StageSection({ title, id }: { title: string; id: string }) {
    const factory = useFactory();
    const stage = findStage(factory, id);
    return (
        stage && (
            <PanelSection title={title}>
                <div className="-mx-2">
                    <StageLink stage={stage} />
                </div>
            </PanelSection>
        )
    );
}
