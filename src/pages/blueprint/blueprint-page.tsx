import { CanvasPage } from "@/app/canvas-page";
import { CodeView } from "@/app/code-view";
import { useFactory, useIsJevOn } from "@/app/factory-context";
import { SwitchItem } from "@/app/switch-item";
import { navigate } from "@/app/use-route";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { BlueprintCanvas } from "@/graph/blueprint-canvas";
import { findFile, findStage, findTransition } from "@/lib/queries";
import type { BlueprintView } from "@/lib/routes";
import { OverviewPanel } from "@/pages/blueprint/overview-panel";
import { StagePanel } from "@/pages/blueprint/stage-panel";
import { TransitionPanel } from "@/pages/blueprint/transition-panel";
import type { BlueprintSelection } from "@/types";

interface BlueprintPageProps {
    view: BlueprintView;
    selection: BlueprintSelection;
}

export function BlueprintPage({ view, selection }: BlueprintPageProps) {
    const factory = useFactory();
    const isJevOn = useIsJevOn();
    return (
        <CanvasPage
            title="Blueprint"
            panelLabel="Stages and transitions"
            selected={selection && `${selection.type} ${selection.id}`}
            toolbar={<ViewSwitch view={view} selection={selection} />}
            panel={<BlueprintPanel selection={selection} />}
        >
            {view === "source" ? (
                <div className="h-full py-3 pl-3">
                    <BlueprintSource />
                </div>
            ) : (
                <BlueprintCanvas
                    factory={factory}
                    selection={selection}
                    isJevOn={isJevOn}
                    onSelect={(next) => navigate({ page: "blueprint", view, selection: next })}
                />
            )}
        </CanvasPage>
    );
}

function BlueprintPanel({ selection }: { selection: BlueprintSelection }) {
    const factory = useFactory();
    const stage = selection?.type === "stage" && findStage(factory, selection.id);
    const transition = selection?.type === "transition" && findTransition(factory, selection.id);
    if (stage) {
        return <StagePanel stage={stage} />;
    }
    return transition ? <TransitionPanel transition={transition} /> : <OverviewPanel />;
}

function BlueprintSource() {
    const factory = useFactory();
    return (
        // Focusable, so that the arrow keys can scroll it.
        <section
            aria-label="Source of the blueprint"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            className="h-full overflow-y-auto rounded-xl border bg-card outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-foreground"
        >
            <CodeView text={findFile(factory, factory.blueprintPath)?.content ?? ""} />
        </section>
    );
}

function ViewSwitch({ view, selection }: BlueprintPageProps) {
    return (
        <ToggleGroup
            aria-label="Show as"
            spacing={0.5}
            className="border bg-card p-1 shadow-sm"
            value={[view]}
            onValueChange={([next]) => {
                // Pressing the active choice again would leave none.
                if (next) {
                    navigate({ page: "blueprint", view: next as BlueprintView, selection });
                }
            }}
        >
            <SwitchItem value="canvas">Canvas</SwitchItem>
            <SwitchItem value="source">YAML</SwitchItem>
        </ToggleGroup>
    );
}
