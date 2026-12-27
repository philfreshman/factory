import { useId } from "react";
import { useIsJevOn } from "@/app/factory-context";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const EXPLANATION = "Show the factory with Jev. This doesn't turn it on in a project.";

/** Changes only what the app shows, because the app never writes. */
export function JevSwitch({ onChange }: { onChange: (isOn: boolean) => void }) {
    const isOn = useIsJevOn();
    const switchId = useId();
    const explanationId = useId();
    return (
        <Tooltip>
            <TooltipTrigger render={<div className="flex shrink-0 items-center gap-2 text-sm" />}>
                {/* Beside the switch and not around it, where a click would switch twice. */}
                <label htmlFor={switchId} className="pointer-coarse:py-3">
                    Jev
                </label>
                <Switch
                    id={switchId}
                    checked={isOn}
                    onCheckedChange={(next) => onChange(next)}
                    aria-describedby={explanationId}
                />
                {/* The tooltip is there only while it is open, and never on a touch screen. */}
                <span id={explanationId} hidden>
                    {EXPLANATION}
                </span>
            </TooltipTrigger>
            <TooltipContent side="bottom">{EXPLANATION}</TooltipContent>
        </Tooltip>
    );
}
