import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRememberedOpen } from "@/app/use-remembered-open";
import type { Route } from "@/lib/routes";

const SIDE_PANEL_KEY = "factory-side-panel";

interface SidePanelState {
    isOpen: boolean;
    setIsOpen: (isOpen: boolean) => void;
}

const SidePanelContext = createContext<SidePanelState | null>(null);

/**
 * Whether the panel beside a canvas is open. This is kept above the pages, because only here a new
 * selection differs from one that was already in the address when the app was loaded.
 */
export function SidePanelProvider({ route, children }: { route: Route; children: ReactNode }) {
    const [isOpen, setIsOpen] = useRememberedOpen(SIDE_PANEL_KEY, true);
    const selected = selectedOn(route);
    const [shown, setShown] = useState(selected);
    if (shown !== selected) {
        setShown(selected);
        // A new selection opens the panel, because it is shown there.
        setIsOpen(isOpen || selected !== null);
    }
    const value = useMemo(() => ({ isOpen, setIsOpen }), [isOpen, setIsOpen]);
    return <SidePanelContext value={value}>{children}</SidePanelContext>;
}

function selectedOn(route: Route): string | null {
    switch (route.page) {
        case "blueprint":
            return route.selection && `${route.selection.type} ${route.selection.id}`;
        case "dependencies":
            return route.selected;
        default:
            return null;
    }
}

export function useSidePanel(): SidePanelState {
    const value = useContext(SidePanelContext);
    if (!value) {
        throw new Error("There is no SidePanelProvider above this component.");
    }
    return value;
}
