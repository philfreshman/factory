import type { Node, NodeProps } from "@xyflow/react";
import { BoxIcon, CircleCheckIcon, type LucideIcon, MessageSquarePlusIcon } from "lucide-react";
import { STAGE_TEXT_COLORS } from "@/lib/stage-looks";
import type { Stage, StageKind } from "../../types";
import { CardFace, CardFrame } from "../canvas/card-face";
import { workerText } from "./describe";
import { GROUP_FOOTER_HEIGHT, GROUP_HEADER_HEIGHT } from "./sizes";

export type StageNode = Node<{ stage: Stage; isSelected: boolean }, "stage">;
export type GroupNode = Node<
    { stage: Stage; isSelected: boolean; nestedStages: string; foreman?: string },
    "stage-group"
>;

const KIND_ICON: Record<StageKind, LucideIcon> = {
    start: MessageSquarePlusIcon,
    work: BoxIcon,
    group: BoxIcon,
    end: CircleCheckIcon,
};

export function StageNodeView({ data: { stage, isSelected } }: NodeProps<StageNode>) {
    return (
        <CardFrame isSelected={isSelected} className="justify-center">
            <CardFace
                icon={KIND_ICON[stage.kind]}
                iconClass={stage.color && STAGE_TEXT_COLORS[stage.color]}
                name={stage.name}
                note={stage.worker && workerText(stage.worker)}
            />
        </CardFrame>
    );
}

export function GroupNodeView({ data }: NodeProps<GroupNode>) {
    const { stage, isSelected, nestedStages, foreman } = data;
    return (
        <CardFrame isSelected={isSelected} className="justify-between">
            <div className="grid items-center" style={{ height: GROUP_HEADER_HEIGHT }}>
                <CardFace icon={KIND_ICON.group} name={stage.name} note={nestedStages} />
            </div>
            {foreman && (
                <p
                    className="flex items-center px-3 text-[11px] text-foreground/70"
                    style={{ height: GROUP_FOOTER_HEIGHT }}
                >
                    <span className="truncate">Orchestrated by {foreman}</span>
                </p>
            )}
        </CardFrame>
    );
}
