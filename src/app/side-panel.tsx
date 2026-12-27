import { ArrowLeftIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/app/button-link";
import { cn } from "@/lib/utils";

export interface SidePanelProps {
    title: string;
    icon?: LucideIcon;
    iconClassName?: string;
    back?: { label: string; address: string };
    footer?: ReactNode;
    children: ReactNode;
}

/** The content of the panel beside a canvas. */
export function SidePanel({
    title,
    icon: Icon,
    iconClassName,
    back,
    footer,
    children,
}: SidePanelProps) {
    return (
        <>
            <div className="flex flex-col items-start gap-1.5 px-4 pt-3 pr-14 pb-2">
                {back && (
                    <ButtonLink
                        href={back.address}
                        variant="ghost"
                        size="sm"
                        className="-ml-2 text-muted-foreground"
                    >
                        <ArrowLeftIcon data-icon="inline-start" />
                        {back.label}
                    </ButtonLink>
                )}
                <h2
                    tabIndex={-1}
                    className="flex min-h-8 items-center gap-2.5 text-lg/snug font-semibold outline-none"
                >
                    {Icon && <Icon className={cn("size-5 shrink-0", iconClassName)} aria-hidden />}
                    {title}
                </h2>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pt-1 pb-5 text-sm/relaxed">
                {children}
            </div>
            {footer && <div className="border-t px-4 py-3">{footer}</div>}
        </>
    );
}

/** A titled part of the panel or of a page. `count` is for lists that can be long. */
export function PanelSection({
    title,
    count,
    children,
}: {
    title: string;
    count?: number;
    children: ReactNode;
}) {
    return (
        <section className="flex flex-col gap-1.5">
            <h3 className="flex justify-between text-xs font-medium text-muted-foreground">
                {title}
                {count !== undefined && <span className="tabular-nums">{count}</span>}
            </h3>
            {children}
        </section>
    );
}
