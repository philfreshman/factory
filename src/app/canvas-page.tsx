import { PanelRightCloseIcon, PanelRightOpenIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { PageTitle } from "@/app/page-title";
import { Button } from "@/components/ui/button";

interface CanvasPageProps {
    title: string;
    panelLabel: string;
    /** What is selected. A new selection opens the panel, because it is shown there. */
    selected: string | null;
    toolbar?: ReactNode;
    panel: ReactNode;
    children: ReactNode;
}

const PANEL_ID = "side-panel";

/** A page that is filled by a canvas, with a panel at the right that can be hidden. */
export function CanvasPage({
    title,
    panelLabel,
    selected,
    toolbar,
    panel,
    children,
}: CanvasPageProps) {
    const [isOpen, setIsOpen] = useState(true);
    const [shown, setShown] = useState(selected);
    if (shown !== selected) {
        setShown(selected);
        setIsOpen(isOpen || selected !== null);
    }
    const panelElement = useFocusWhenLost(selected);
    const Icon = isOpen ? PanelRightCloseIcon : PanelRightOpenIcon;
    return (
        <div className="relative flex h-full bg-canvas">
            <PageTitle className="sr-only">{title}</PageTitle>
            <div className="flex min-w-0 flex-1 flex-col">
                {/* In a row of its own, because the canvas would put its first card under it. */}
                {toolbar && <div className="flex justify-center pt-3">{toolbar}</div>}
                <div className="min-h-0 flex-1">{children}</div>
            </div>
            <Button
                variant="outline"
                size="icon-sm"
                className="absolute top-6 right-6 z-10"
                aria-label={isOpen ? "Hide the panel" : "Show the panel"}
                aria-expanded={isOpen}
                aria-controls={PANEL_ID}
                onClick={() => setIsOpen(!isOpen)}
            >
                <Icon />
            </Button>
            <aside
                ref={panelElement}
                id={PANEL_ID}
                aria-label={panelLabel}
                hidden={!isOpen}
                className="m-3 flex w-80 shrink-0 flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm [[hidden]]:hidden"
            >
                {panel}
            </aside>
        </div>
    );
}

/**
 * A link in the panel disappears when it replaces the content of the panel, and the focus with it.
 * The title of the panel then takes it, so that Tab goes on from here and not from the top.
 */
function useFocusWhenLost(selected: string | null): RefObject<HTMLElement | null> {
    const panel = useRef<HTMLElement>(null);
    const lastSelected = useRef(selected);
    useEffect(() => {
        if (lastSelected.current === selected) {
            return;
        }
        lastSelected.current = selected;
        if (document.activeElement === document.body) {
            panel.current?.querySelector("h2")?.focus();
        }
    }, [selected]);
    return panel;
}
