import { Panel, useReactFlow } from "@xyflow/react";
import { type LucideIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FIT_OPTIONS } from "./fit";

const ZOOM_DURATION_MS = 200;

export function ZoomToolbar() {
    const { zoomIn, zoomOut, fitView } = useReactFlow();
    return (
        <Panel position="bottom-right" className="m-3">
            <fieldset
                aria-label="Zoom"
                className="flex gap-1 rounded-xl border bg-card p-1 text-card-foreground shadow-sm"
            >
                <ToolbarButton
                    label="Zoom out"
                    icon={MinusIcon}
                    onClick={() => void zoomOut({ duration: zoomDuration() })}
                />
                <ToolbarButton
                    label="Zoom in"
                    icon={PlusIcon}
                    onClick={() => void zoomIn({ duration: zoomDuration() })}
                />
                <ToolbarButton
                    label="Fit to window"
                    icon={MaximizeIcon}
                    onClick={() => void fitView({ ...FIT_OPTIONS, duration: zoomDuration() })}
                />
            </fieldset>
        </Panel>
    );
}

interface ToolbarButtonProps {
    label: string;
    icon: LucideIcon;
    onClick: () => void;
}

function ToolbarButton({ label, icon: Icon, onClick }: ToolbarButtonProps) {
    return (
        <Button variant="ghost" size="icon" aria-label={label} title={label} onClick={onClick}>
            <Icon aria-hidden />
        </Button>
    );
}

/** Asked at each click, because the setting can change while the page is open. */
function zoomDuration(): number {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ZOOM_DURATION_MS;
}
