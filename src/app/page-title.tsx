import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The only `h1` of a page. It gets the focus when the page opens. */
export function PageTitle({ children, className }: { children: ReactNode; className?: string }) {
    return (
        <h1
            tabIndex={-1}
            className={cn("text-2xl font-semibold tracking-tight outline-none", className)}
        >
            {children}
        </h1>
    );
}
