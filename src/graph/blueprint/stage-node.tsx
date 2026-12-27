import type { Node, NodeProps } from "@xyflow/react";
import { STAGE_ICONS, STAGE_TEXT_COLORS } from "@/lib/stage-looks";
import type { Stage } from "../../types";
import { CardFace, CardFrame } from "../canvas/card-face";
import { workerText } from "./describe";
import { GROUP_FOOTER_HEIGHT, GROUP_HEADER_HEIGHT } from "./sizes";

interface StageData extends Record<string, unknown> {
    stage: Stage;
    isSelected: boolean;
    hasJevMark: boolean;
}

export type StageNode = Node<StageData, "stage">;
export type GroupNode = Node<StageData & { nestedStages: string; runner?: string }, "stage-group">;

const JEV_MARK = "Jev";

export function StageNodeView({ data: { stage, isSelected, hasJevMark } }: NodeProps<StageNode>) {
    return (
        <CardFrame isSelected={isSelected} className="justify-center">
            <CardFace
                icon={STAGE_ICONS[stage.kind]}
                iconClass={stage.color && STAGE_TEXT_COLORS[stage.color]}
                name={stage.name}
                note={stage.worker && workerText(stage.worker)}
                mark={hasJevMark && JEV_MARK}
            />
        </CardFrame>
    );
}

export function GroupNodeView({ data }: NodeProps<GroupNode>) {
    const { stage, isSelected, hasJevMark, nestedStages, runner } = data;
    return (
        <CardFrame isSelected={isSelected} className="justify-between bg-node">
            <div className="grid items-center" style={{ height: GROUP_HEADER_HEIGHT }}>
                <CardFace
                    icon={STAGE_ICONS.group}
                    name={stage.name}
                    note={nestedStages}
                    mark={hasJevMark && JEV_MARK}
                />
            </div>
            {runner && (
                <p
                    className="flex items-center px-3 text-[14px] text-muted-foreground"
                    style={{ height: GROUP_FOOTER_HEIGHT }}
                >
                    <span className="truncate">Run by {runner}</span>
                </p>
            )}
        </CardFrame>
    );
}
