import type { Node, NodeProps } from "@xyflow/react";
import { WorkflowIcon } from "lucide-react";
import { KINDS } from "@/lib/kinds";
import { cn } from "@/lib/utils";
import type { DefinitionKind } from "../../types";
import { CardFace, CardFrame } from "../canvas/card-face";

export type CardKind = DefinitionKind | "blueprint";
export type DefinitionNode = Node<
    { kind: CardKind; name: string; isSelected: boolean; isDimmed: boolean },
    "definition"
>;
export type HeadingNode = Node<{ text: string }, "heading">;

const KIND_COLOR: Record<CardKind, string> = {
    blueprint: "text-stage-green",
    agent: "text-stage-blue",
    skill: "text-stage-purple",
    rule: "text-stage-orange",
    hook: "text-stage-pink",
};

export function DefinitionNodeView({ data }: NodeProps<DefinitionNode>) {
    const { kind, name, isSelected, isDimmed } = data;
    return (
        <CardFrame
            isSelected={isSelected}
            className={cn(
                "justify-center transition-opacity motion-reduce:transition-none",
                isDimmed && "opacity-35",
            )}
        >
            <CardFace
                icon={kind === "blueprint" ? WorkflowIcon : KINDS[kind].icon}
                iconClass={KIND_COLOR[kind]}
                name={name}
                note={kind}
                notePlace="below"
            />
        </CardFrame>
    );
}

export function HeadingNodeView({ data }: NodeProps<HeadingNode>) {
    return <h2 className="text-[15px] font-medium text-muted-foreground">{data.text}</h2>;
}
