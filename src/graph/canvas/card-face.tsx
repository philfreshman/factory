import { Handle, Position } from "@xyflow/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface CardFaceProps {
    icon: LucideIcon;
    iconClass?: string;
    name: string;
    /** A small text about it. */
    note?: string;
    /** One short word in a frame, at the right end. */
    mark?: string | false;
    /** Below the name, the note leaves a narrow card its whole width for the name. */
    notePlace?: "beside" | "below";
}

/** Icon and name at the left, and a small note at the right or below the name. */
export function CardFace({
    icon: Icon,
    iconClass,
    name,
    note,
    mark,
    notePlace = "beside",
}: CardFaceProps) {
    const isBelow = notePlace === "below";
    return (
        <div className="flex min-w-0 items-center gap-2.5 px-3">
            <Icon aria-hidden className={cn("size-4 shrink-0", iconClass)} />
            <div
                className={cn(
                    "flex min-w-0 flex-1",
                    isBelow ? "flex-col" : "items-center justify-between gap-2",
                )}
            >
                <span className="truncate text-[17px]/[21px] font-semibold" title={name}>
                    {name}
                </span>
                {note && (
                    <span
                        className="min-w-0 shrink-3 truncate text-[14px]/[17px] text-muted-foreground"
                        title={note}
                    >
                        {note}
                    </span>
                )}
            </div>
            {mark && (
                <span className="shrink-0 rounded-sm border border-edge/60 px-1 text-[11px]/[16px] font-medium text-muted-foreground">
                    {mark}
                </span>
            )}
        </div>
    );
}

/**
 * The library doesn't draw a line without these. Where they are doesn't matter, because the layout
 * computes the points of each line.
 */
function LineEnds() {
    return (
        <>
            <Handle
                type="target"
                position={Position.Top}
                isConnectable={false}
                className="hidden"
            />
            <Handle
                type="source"
                position={Position.Bottom}
                isConnectable={false}
                className="hidden"
            />
        </>
    );
}

interface CardFrameProps {
    isSelected: boolean;
    className?: string;
    children: React.ReactNode;
}

export function CardFrame({ isSelected, className, children }: CardFrameProps) {
    return (
        <div
            className={cn(
                "flex size-full flex-col rounded-xl border bg-card text-foreground",
                isSelected ? "border-selected ring-4 ring-accent" : "border-edge/60",
                className,
            )}
        >
            {children}
            <LineEnds />
        </div>
    );
}
