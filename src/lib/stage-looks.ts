import { BoxIcon, CircleCheckIcon, MessageSquarePlusIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { StageColor, StageKind } from "@/types";

/** The same icons as on the canvas, `src/graph/blueprint/stage-node.tsx`. */
export const STAGE_ICONS: Record<StageKind, LucideIcon> = {
    start: MessageSquarePlusIcon,
    work: BoxIcon,
    group: BoxIcon,
    end: CircleCheckIcon,
};

// Whole class names, because Tailwind only finds those.
export const STAGE_TEXT_COLORS: Record<StageColor, string> = {
    blue: "text-stage-blue",
    orange: "text-stage-orange",
    pink: "text-stage-pink",
    purple: "text-stage-purple",
    green: "text-stage-green",
};
