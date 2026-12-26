import { ChangeButton } from "@/app/change/change-button";
import { useFactory } from "@/app/factory-context";
import { DefinitionLink, StageLink, TransitionLink } from "@/app/factory-links";
import { InlineMarkdown } from "@/app/markdown";
import { PanelSection, SidePanel } from "@/app/side-panel";
import { useBlueprintAddress } from "@/app/use-route";
import { Badge } from "@/components/ui/badge";
import { stagePrompt } from "@/lib/prompts";
import { findStage, nestedStagesOf, stageLabel } from "@/lib/queries";
import { STAGE_ICONS, STAGE_TEXT_COLORS } from "@/lib/stage-looks";
import { TransitionGate } from "@/pages/blueprint/transition-gate";
import type { Stage, Transition } from "@/types";

export function StagePanel({ stage }: { stage: Stage }) {
    const factory = useFactory();
    const addressFor = useBlueprintAddress();
    const parent = stage.parent === undefined ? undefined : findStage(factory, stage.parent);
    const transitionsOut = factory.transitions.filter(({ from }) => from === stage.id);
    const transitionsIn = factory.transitions.filter(({ to }) => to === stage.id);
    return (
        <SidePanel
            title={stageLabel(factory, stage.id)}
            icon={STAGE_ICONS[stage.kind]}
            iconClassName={stage.color && STAGE_TEXT_COLORS[stage.color]}
            back={{ label: "Overview", address: addressFor(null) }}
            footer={<ChangeButton prompt={stagePrompt(factory, stage)} />}
        >
            {stage.summary !== "" && (
                <p>
                    <InlineMarkdown text={stage.summary} />
                </p>
            )}
            {stage.worker && (
                <PanelSection title="Worker">
                    <div className="-mx-2">
                        <DefinitionLink id={stage.worker} />
                    </div>
                </PanelSection>
            )}
            <TextList title="Inputs" texts={stage.inputs} />
            <TextList title="Outputs" texts={stage.outputs} />
            <Gates transitions={[...transitionsOut, ...transitionsIn]} />
            <Transitions title="Transitions out" transitions={transitionsOut} />
            <Transitions title="Transitions in" transitions={transitionsIn} />
            <Stages title="Nested stages" stages={nestedStagesOf(factory, stage.id)} />
            <Stages title="Part of" stages={parent ? [parent] : []} />
            <Integrations names={stage.integrations} />
        </SidePanel>
    );
}

function TextList({ title, texts }: { title: string; texts: string[] }) {
    return (
        texts.length > 0 && (
            <PanelSection title={title}>
                <ul className="flex list-disc flex-col gap-1 pl-4 marker:text-muted-foreground">
                    {texts.map((text) => (
                        <li key={text}>
                            <InlineMarkdown text={text} />
                        </li>
                    ))}
                </ul>
            </PanelSection>
        )
    );
}

function Gates({ transitions }: { transitions: Transition[] }) {
    const gated = transitions.filter(({ gate }) => gate !== undefined);
    return (
        gated.length > 0 && (
            <PanelSection title="Gates">
                <ul className="flex flex-col gap-2">
                    {gated.map((transition) => (
                        <li key={transition.id}>
                            <TransitionGate transition={transition} />
                        </li>
                    ))}
                </ul>
            </PanelSection>
        )
    );
}

function Transitions({ title, transitions }: { title: string; transitions: Transition[] }) {
    return (
        transitions.length > 0 && (
            <PanelSection title={title}>
                <ul className="-mx-2 flex flex-col gap-1">
                    {transitions.map((transition) => (
                        <li key={transition.id}>
                            <TransitionLink transition={transition} />
                            <p className="pr-2 pl-8 text-xs text-muted-foreground">
                                <InlineMarkdown text={transition.when} />
                            </p>
                        </li>
                    ))}
                </ul>
            </PanelSection>
        )
    );
}

function Stages({ title, stages }: { title: string; stages: Stage[] }) {
    return (
        stages.length > 0 && (
            <PanelSection title={title}>
                <ul className="-mx-2">
                    {stages.map((stage) => (
                        <li key={stage.id}>
                            <StageLink stage={stage} name={stage.name} />
                        </li>
                    ))}
                </ul>
            </PanelSection>
        )
    );
}

function Integrations({ names }: { names: string[] }) {
    return (
        names.length > 0 && (
            <PanelSection title="Connected to">
                <ul className="flex flex-wrap gap-1.5">
                    {names.map((name) => (
                        <li key={name}>
                            <Badge variant="secondary">{name}</Badge>
                        </li>
                    ))}
                </ul>
            </PanelSection>
        )
    );
}
