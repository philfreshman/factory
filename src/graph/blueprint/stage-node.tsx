import type { Node, NodeProps } from "@xyflow/react";
import { STAGE_ICONS, STAGE_TEXT_COLORS } from "@/lib/stage-looks";
import type { Stage } from "../../types";
import { CardFace, CardFrame } from "../canvas/card-face";
import { workerText } from "./describe";
import { GROUP_FOOTER_HEIGHT, GROUP_HEADER_HEIGHT } from "./sizes";

export type StageNode = Node<{ stage: Stage; isSelected: boolean }, "stage">;
export type GroupNode = Node<
    { stage: Stage; isSelected: boolean; nestedStages: string; coordinator?: string },
    "stage-group"
>;

export function StageNodeView({ data: { stage, isSelected } }: NodeProps<StageNode>) {
    return (
        <CardFrame isSelected={isSelected} className="justify-center">
            <CardFace
                icon={STAGE_ICONS[stage.kind]}
                iconClass={stage.color && STAGE_TEXT_COLORS[stage.color]}
                name={stage.name}
                note={stage.worker && workerText(stage.worker)}
            />
        </CardFrame>
    );
}

export function GroupNodeView({ data }: NodeProps<GroupNode>) {
    const { stage, isSelected, nestedStages, coordinator } = data;
    return (
        <CardFrame isSelected={isSelected} className="justify-between">
            <div className="grid items-center" style={{ height: GROUP_HEADER_HEIGHT }}>
                <CardFace icon={STAGE_ICONS.group} name={stage.name} note={nestedStages} />
            </div>
            {coordinator && (
                <p
                    className="flex items-center px-3 text-[11px] text-foreground/70"
                    style={{ height: GROUP_FOOTER_HEIGHT }}
                >
                    <span className="truncate">Orchestrated by {coordinator}</span>
                </p>
            )}
        </CardFrame>
    );
}
