import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useStoredState } from "@/app/change/use-stored-state";
import type { ChangeState } from "@/change-types";
import { watchChange } from "@/lib/change-client";

/** What the person does in the panel. It has to survive a reload while Claude Code works. */
interface PanelState {
    isOpen: boolean;
    /** The start of the request, from the button that opened the panel. */
    about: string;
    draft: string;
}

interface ChangeContextValue extends PanelState {
    /** `null` until the server has told it. */
    state: ChangeState | null;
    updatePanel: (changes: Partial<PanelState>) => void;
}

const PANEL_KEY = "factory-change-panel";
const CLOSED_PANEL: PanelState = { isOpen: false, about: "", draft: "" };

const ChangeContext = createContext<ChangeContextValue | null>(null);

export function ChangeProvider({
    isEnabled,
    children,
}: {
    isEnabled: boolean;
    children: ReactNode;
}) {
    return isEnabled ? <WatchingProvider>{children}</WatchingProvider> : children;
}

function WatchingProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<ChangeState | null>(null);
    const [panel, updatePanel] = useStoredState(PANEL_KEY, CLOSED_PANEL);
    useEffect(() => {
        const controller = new AbortController();
        void watchChange(setState, controller.signal);
        return () => controller.abort();
    }, []);
    const value = useMemo(() => ({ ...panel, state, updatePanel }), [panel, state, updatePanel]);
    return <ChangeContext value={value}>{children}</ChangeContext>;
}

/** `null` where no server can start Claude Code, such as in a build. */
export function useChange(): ChangeContextValue | null {
    return useContext(ChangeContext);
}
