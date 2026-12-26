import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { ReactNode, RefObject } from "react";
import { useStoredState } from "@/app/change/use-stored-state";
import type { ChangeRequest, ChangeState } from "@/change-types";
import { watchChange } from "@/lib/change-client";

/** What the person does in the panel. It has to survive a reload while Claude Code works. */
interface PanelState extends Pick<ChangeRequest, "model" | "effort"> {
    isOpen: boolean;
    /** The start of the draft that a button wrote. The person may have changed it since. */
    prompt: string;
    draft: string;
}

interface ChangeContextValue extends PanelState {
    /** `null` until the server has told it. */
    state: ChangeState | null;
    updatePanel: (changes: Partial<PanelState>) => void;
    /** Opens the panel, or leads back to it when it is open. */
    openPanel: (prompt?: string) => void;
    input: RefObject<HTMLTextAreaElement | null>;
}

const PANEL_KEY = "factory-change-panel";
const CLOSED_PANEL: PanelState = {
    isOpen: false,
    prompt: "",
    draft: "",
    model: "claude-opus-5-6",
    effort: "high",
};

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
    const input = useRef<HTMLTextAreaElement>(null);
    const openPanel = useCallback<ChangeContextValue["openPanel"]>(
        (prompt) => {
            updatePanel((current) => ({ ...startDraft(current, prompt), isOpen: true }));
            input.current?.focus();
        },
        [updatePanel],
    );
    const value = useMemo(
        () => ({ ...panel, state, updatePanel, openPanel, input }),
        [panel, state, updatePanel, openPanel],
    );
    return <ChangeContext value={value}>{children}</ChangeContext>;
}

/** Replaces the start that another button wrote, and keeps what the person wrote. */
function startDraft(panel: PanelState, prompt: string | undefined): Partial<PanelState> {
    if (prompt === undefined) {
        return {};
    }
    const isUntouched = panel.draft.startsWith(panel.prompt);
    const written = isUntouched ? panel.draft.slice(panel.prompt.length) : panel.draft;
    return { prompt, draft: prompt + written };
}

/** `null` where no server can start Claude Code, such as in a build. */
export function useChange(): ChangeContextValue | null {
    return useContext(ChangeContext);
}
