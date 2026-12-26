import { ArrowLeftIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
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
    const heading = useFocusWhenLost(title);
    return (
        <>
            <div className="flex flex-col items-start gap-1 px-4 pt-3 pr-14 pb-2">
                {back && (
                    <ButtonLink
                        href={back.address}
                        variant="ghost"
                        size="xs"
                        className="-ml-2 text-muted-foreground"
                    >
                        <ArrowLeftIcon data-icon="inline-start" />
                        {back.label}
                    </ButtonLink>
                )}
                <h2
                    ref={heading}
                    tabIndex={-1}
                    className="flex min-h-7 items-center gap-2 text-base font-semibold outline-none"
                >
                    {Icon && <Icon className={cn("size-4 shrink-0", iconClassName)} aria-hidden />}
                    {title}
                </h2>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pt-1 pb-4 text-sm">
                {children}
            </div>
            {footer && <div className="border-t px-4 py-3">{footer}</div>}
        </>
    );
}

/**
 * A link in the panel disappears when it replaces the content of the panel, and the focus with it.
 * The title then takes it, so that Tab goes on from here and not from the top of the page.
 */
function useFocusWhenLost(title: string): RefObject<HTMLHeadingElement | null> {
    const heading = useRef<HTMLHeadingElement>(null);
    const shownTitle = useRef(title);
    useEffect(() => {
        if (shownTitle.current !== title) {
            shownTitle.current = title;
            if (document.activeElement === document.body) {
                heading.current?.focus();
            }
        }
    }, [title]);
    return heading;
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
