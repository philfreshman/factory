import type { ComponentProps } from "react";
import { ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

/** One choice of a switch. The active one is filled, because a light gray is easy to miss. */
export function SwitchItem({ className, ...props }: ComponentProps<typeof ToggleGroupItem>) {
    return (
        <ToggleGroupItem
            className={cn(
                "aria-pressed:bg-primary aria-pressed:text-primary-foreground",
                className,
            )}
            {...props}
        />
    );
}
