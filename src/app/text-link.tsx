import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function TextLink({ className, children, ...props }: ComponentProps<"a">) {
    return (
        <a
            className={cn(
                "rounded-sm underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
                className,
            )}
            {...props}
        >
            {children}
        </a>
    );
}
