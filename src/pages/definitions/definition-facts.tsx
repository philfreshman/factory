import { FileIcon } from "lucide-react";
import { useFactory } from "@/app/factory-context";
import { RelationList, StageLink } from "@/app/factory-links";
import { IconLink } from "@/app/icon-link";
import { PanelSection } from "@/app/side-panel";
import { Badge } from "@/components/ui/badge";
import { findFile, stagesDoneBy, usedByOf, usesOf } from "@/lib/queries";
import type { Relation } from "@/lib/queries";
import { addressOf } from "@/lib/routes";
import { shownSettings } from "@/lib/settings";
import type { ShownSetting } from "@/lib/settings";
import type { Definition, DefinitionId, Stage } from "@/types";

const TITLE_ID = "definition-facts";

/** Everything about a definition besides its text: settings, stages, dependencies and file. */
export function DefinitionFacts({ definition }: { definition: Definition }) {
    const factory = useFactory();
    return (
        <aside aria-labelledby={TITLE_ID} className="flex min-w-0 flex-col gap-5">
            <h2 id={TITLE_ID} className="sr-only">
                Settings and dependencies
            </h2>
            <Settings settings={shownSettings(definition)} />
            <Stages stages={stagesDoneBy(factory, definition.id)} />
            <Relations of={definition.id} title="Uses" relations={usesOf(factory, definition.id)} />
            <Relations
                of={definition.id}
                title="Used by"
                relations={usedByOf(factory, definition.id)}
            />
            <DefinitionFile path={definition.path} />
        </aside>
    );
}

function Settings({ settings }: { settings: ShownSetting[] }) {
    return (
        settings.length > 0 && (
            <PanelSection title="Settings">
                <dl className="flex flex-col gap-2 text-sm">
                    {settings.map(({ key, label, value }) => (
                        <div key={key} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3">
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="wrap-anywhere">
                                <SettingValue value={value} />
                            </dd>
                        </div>
                    ))}
                </dl>
            </PanelSection>
        )
    );
}

function SettingValue({ value }: { value: ShownSetting["value"] }) {
    if (typeof value === "string") {
        return value;
    }
    return (
        <ul className="flex flex-wrap gap-1.5">
            {value.map((item) => (
                <li key={item}>
                    <Badge variant="secondary" className="bg-card">
                        {item}
                    </Badge>
                </li>
            ))}
        </ul>
    );
}

function Stages({ stages }: { stages: Stage[] }) {
    return (
        stages.length > 0 && (
            <PanelSection title="Works in">
                <ul className="-mx-2">
                    {stages.map((stage) => (
                        <li key={stage.id}>
                            <StageLink stage={stage} />
                        </li>
                    ))}
                </ul>
            </PanelSection>
        )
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
            <PanelSection title={title}>
                <div className="-mx-2">
                    <RelationList of={of} relations={relations} />
                </div>
            </PanelSection>
        )
    );
}

function DefinitionFile({ path }: { path: string }) {
    const factory = useFactory();
    return (
        <PanelSection title="File">
            {findFile(factory, path) ? (
                <div className="-mx-2">
                    <IconLink
                        address={addressOf({ page: "files", path })}
                        icon={FileIcon}
                        iconClassName="text-muted-foreground"
                    >
                        {path}
                    </IconLink>
                </div>
            ) : (
                <p className="font-mono text-xs wrap-anywhere">{path}</p>
            )}
        </PanelSection>
    );
}
