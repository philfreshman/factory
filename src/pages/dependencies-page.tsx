import { ArrowRightIcon } from "lucide-react";
import { CanvasPage } from "@/app/canvas-page";
import { useFactory } from "@/app/factory-context";
import { RelationList } from "@/app/factory-links";
import { IconLink } from "@/app/icon-link";
import { InlineMarkdown } from "@/app/markdown";
import { PanelSection, SidePanel } from "@/app/side-panel";
import { navigate } from "@/app/use-route";
import { DependencyGraph } from "@/graph/dependency-graph";
import { KIND_ORDER, KINDS } from "@/lib/kinds";
import { definitionsOfKind, findDefinition, usedByOf, usesOf } from "@/lib/queries";
import type { Relation } from "@/lib/queries";
import { addressOf } from "@/lib/routes";
import { tellingDescription } from "@/lib/settings";
import type { Definition, DefinitionId, DefinitionKind } from "@/types";

export function DependenciesPage({ selected }: { selected: DefinitionId | null }) {
    const factory = useFactory();
    const definition = selected && findDefinition(factory, selected);
    return (
        <CanvasPage
            title="Dependencies"
            panelLabel="Definitions"
            selected={selected}
            panel={definition ? <SelectedPanel definition={definition} /> : <DefinitionsPanel />}
        >
            <DependencyGraph
                factory={factory}
                selected={selected}
                onSelect={(id) => navigate({ page: "dependencies", selected: id })}
            />
        </CanvasPage>
    );
}

function DefinitionsPanel() {
    return (
        <SidePanel title="Overview">
            <p>Select a definition to see what it uses, and what uses it.</p>
            {KIND_ORDER.map((kind) => (
                <DefinitionsOfKind key={kind} kind={kind} />
            ))}
        </SidePanel>
    );
}

function DefinitionsOfKind({ kind }: { kind: DefinitionKind }) {
    const definitions = definitionsOfKind(useFactory(), kind);
    return (
        definitions.length > 0 && (
            <PanelSection title={KINDS[kind].many} count={definitions.length}>
                <ul className="-mx-2">
                    {definitions.map(({ id, name }) => (
                        <li key={id}>
                            <IconLink
                                address={addressOf({ page: "dependencies", selected: id })}
                                icon={KINDS[kind].icon}
                                iconClassName="text-muted-foreground"
                            >
                                {name}
                            </IconLink>
                        </li>
                    ))}
                </ul>
            </PanelSection>
        )
    );
}

function SelectedPanel({ definition }: { definition: Definition }) {
    const factory = useFactory();
    const { icon, one } = KINDS[definition.kind];
    const description = tellingDescription(definition);
    const uses = usesOf(factory, definition.id);
    const usedBy = usedByOf(factory, definition.id);
    return (
        <SidePanel
            title={definition.name}
            icon={icon}
            iconClassName="text-muted-foreground"
            back={{
                label: "Overview",
                address: addressOf({ page: "dependencies", selected: null }),
            }}
        >
            {description && (
                <p>
                    <InlineMarkdown text={description} />
                </p>
            )}
            <div className="-mx-2">
                <IconLink
                    address={addressOf({ page: "definition", id: definition.id })}
                    icon={ArrowRightIcon}
                    iconClassName="text-muted-foreground"
                >
                    Open the page of this {one.toLowerCase()}
                </IconLink>
            </div>
            <Relations of={definition.id} title="Uses" relations={uses} />
            <Relations of={definition.id} title="Used by" relations={usedBy} />
            {uses.length + usedBy.length === 0 && (
                <p className="text-muted-foreground">It uses nothing, and nothing uses it.</p>
            )}
        </SidePanel>
    );
}

interface RelationsProps {
    of: DefinitionId;
    title: string;
    relations: Relation[];
}

function Relations({ of, title, relations }: RelationsProps) {
    return (
        relations.length > 0 && (
            <PanelSection title={title} count={relations.length}>
                <div className="-mx-2">
                    <RelationList of={of} relations={relations} />
                </div>
            </PanelSection>
        )
    );
}
