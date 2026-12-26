import { Handle, Position } from "@xyflow/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface CardFaceProps {
    icon: LucideIcon;
    iconClass?: string;
    name: string;
    /** The small text at the right. */
    note?: string;
}

/** Icon and name at the left, a small note at the right. */
export function CardFace({ icon: Icon, iconClass, name, note }: CardFaceProps) {
    return (
        <div className="flex min-w-0 items-center gap-2 px-3">
            <Icon aria-hidden className={cn("size-3.5 shrink-0", iconClass)} />
            <span className="truncate text-[13px] font-semibold" title={name}>
                {name}
            </span>
            {note && (
                <span
                    className="ml-auto min-w-0 shrink-3 truncate pl-1 text-[11px] text-foreground/70"
                    title={note}
                >
                    {note}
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
                "flex size-full flex-col rounded-lg border bg-node text-foreground",
                isSelected ? "border-selected bg-card ring-1 ring-selected" : "border-edge/60",
                className,
            )}
        >
            {children}
            <LineEnds />
        </div>
    );
}
