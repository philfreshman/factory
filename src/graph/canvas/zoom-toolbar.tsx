import { Panel, useReactFlow } from "@xyflow/react";
import { type LucideIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FIT_OPTIONS } from "./fit";
import type { RememberedView } from "./remembered-view";

const ZOOM_DURATION_MS = 200;

export function ZoomToolbar({ rememberedView }: { rememberedView: RememberedView }) {
    const { zoomIn, zoomOut, fitView, getViewport } = useReactFlow();

    async function zoomAndRemember(zoom: typeof zoomIn) {
        await zoom({ duration: zoomDuration() });
        rememberedView.save(getViewport());
    }

    function fitAndForget() {
        rememberedView.forget();
        void fitView({ ...FIT_OPTIONS, duration: zoomDuration() });
    }

    return (
        <Panel position="bottom-right" className="m-3">
            <fieldset
                aria-label="Zoom"
                className="flex gap-1 rounded-xl border bg-card p-1 text-card-foreground shadow-sm"
            >
                <ToolbarButton
                    label="Zoom out"
                    icon={MinusIcon}
                    onClick={() => void zoomAndRemember(zoomOut)}
                />
                <ToolbarButton
                    label="Zoom in"
                    icon={PlusIcon}
                    onClick={() => void zoomAndRemember(zoomIn)}
                />
                <ToolbarButton label="Fit to window" icon={MaximizeIcon} onClick={fitAndForget} />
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
