import { ChangeButton } from "@/app/change-button";
import { useFactory } from "@/app/factory-context";
import { DefinitionLink, StageLink, TransitionLink } from "@/app/factory-links";
import { InlineMarkdown } from "@/app/markdown";
import { PanelSection, SidePanel } from "@/app/side-panel";
import { blueprintPrompt } from "@/lib/prompts";
import { depthOf } from "@/lib/queries";
import type { Stage } from "@/types";

const INDENT_REM = 1;

export function OverviewPanel() {
    const factory = useFactory();
    const { description, coordinator, stages, transitions } = factory;
    return (
        <SidePanel title="Overview" footer={<ChangeButton prompt={blueprintPrompt(factory)} />}>
            {description !== "" && (
                <p>
                    <InlineMarkdown text={description} />
                </p>
            )}
            {coordinator && (
                <PanelSection title="Run by">
                    <div className="-mx-2">
                        <DefinitionLink id={coordinator} />
                    </div>
                </PanelSection>
            )}
            {stages.length > 0 && (
                <PanelSection title="Stages" count={stages.length}>
                    <ul className="-mx-2">
                        {stages.map((stage) => (
                            <StageItem key={stage.id} stage={stage} />
                        ))}
                    </ul>
                </PanelSection>
            )}
            {transitions.length > 0 && (
                <PanelSection title="Transitions" count={transitions.length}>
                    <ul className="-mx-2">
                        {transitions.map((transition) => (
                            <li key={transition.id}>
                                <TransitionLink transition={transition} />
                            </li>
                        ))}
                    </ul>
                </PanelSection>
            )}
        </SidePanel>
    );
}

function StageItem({ stage }: { stage: Stage }) {
    const factory = useFactory();
    return (
        <li style={{ paddingLeft: `${depthOf(factory, stage) * INDENT_REM}rem` }}>
            {/* The indent already says which stage it is nested in. */}
            <StageLink stage={stage} name={stage.name} />
        </li>
    );
}
