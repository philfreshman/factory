import { MoveRightIcon, WorkflowIcon } from "lucide-react";
import { useFactory } from "@/app/factory-context";
import { IconLink } from "@/app/icon-link";
import { useBlueprintAddress } from "@/app/use-route";
import { KINDS } from "@/lib/kinds";
import { relationName, stageLabel, transitionLabel } from "@/lib/queries";
import type { Relation } from "@/lib/queries";
import { addressOf, HOME, splitDefinitionId } from "@/lib/routes";
import { STAGE_ICONS, STAGE_TEXT_COLORS } from "@/lib/stage-looks";
import { BLUEPRINT_ID } from "@/types";
import type { DefinitionId, DependencyVia, Stage, Transition } from "@/types";

export function StageLink({ stage, name }: { stage: Stage; name?: string }) {
    const factory = useFactory();
    const addressFor = useBlueprintAddress();
    return (
        <IconLink
            address={addressFor({ type: "stage", id: stage.id })}
            icon={STAGE_ICONS[stage.kind]}
            iconClassName={stage.color && STAGE_TEXT_COLORS[stage.color]}
        >
            {name ?? stageLabel(factory, stage.id)}
        </IconLink>
    );
}

export function TransitionLink({ transition }: { transition: Transition }) {
    const factory = useFactory();
    const addressFor = useBlueprintAddress();
    return (
        <IconLink
            address={addressFor({ type: "transition", id: transition.id })}
            icon={MoveRightIcon}
            iconClassName="text-muted-foreground"
        >
            {transitionLabel(factory, transition)}
        </IconLink>
    );
}

export function DefinitionLink({ id }: { id: Relation["id"] }) {
    const factory = useFactory();
    const isBlueprint = id === BLUEPRINT_ID;
    return (
        <IconLink
            address={addressOf(isBlueprint ? HOME : { page: "definition", id })}
            icon={isBlueprint ? WorkflowIcon : KINDS[splitDefinitionId(id).kind].icon}
            iconClassName="text-muted-foreground"
        >
            {relationName(factory, id)}
        </IconLink>
    );
}

const VIA_TEXTS: Record<DependencyVia, string> = {
    stage: "worker of a stage",
    setting: "named in the settings",
    mention: "named in the text",
};

interface RelationListProps {
    /** The definition that the relations belong to. */
    of: DefinitionId;
    relations: Relation[];
}

export function RelationList({ of, relations }: RelationListProps) {
    const isCoordinator = useFactory().coordinator === of;
    const reasonFor = (via: DependencyVia) =>
        via === "stage" && isCoordinator ? "runs it" : VIA_TEXTS[via];
    return (
        <ul>
            {relations.map(({ id, via }) => (
                <li key={id} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                        <DefinitionLink id={id} />
                    </div>
                    <span className="shrink-0 pr-2 text-xs text-muted-foreground">
                        {via.map(reasonFor).join(", ")}
                    </span>
                </li>
            ))}
        </ul>
    );
}
