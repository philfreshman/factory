import { useFactory } from "@/app/factory-context";
import { InlineMarkdown } from "@/app/markdown";
import { PageTitle } from "@/app/page-title";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { KINDS } from "@/lib/kinds";
import { definitionsOfKind } from "@/lib/queries";
import { addressOf } from "@/lib/routes";
import { highlightsOf, tellingDescription } from "@/lib/settings";
import type { Definition, DefinitionKind } from "@/types";

export function DefinitionsPage({ kind }: { kind: DefinitionKind }) {
    const factory = useFactory();
    const { many, about } = KINDS[kind];
    const definitions = definitionsOfKind(factory, kind);
    return (
        <div className="flex flex-col gap-6 p-5 sm:p-7">
            <div className="flex flex-col gap-2">
                <PageTitle>{many}</PageTitle>
                <p className="text-sm text-muted-foreground">{about}</p>
            </div>
            {definitions.length > 0 ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-4">
                    {definitions.map((definition) => (
                        <li key={definition.id} className="flex">
                            <DefinitionCard definition={definition} />
                        </li>
                    ))}
                </ul>
            ) : (
                <Empty>
                    <EmptyHeader>
                        <EmptyTitle>No {many.toLowerCase()} yet</EmptyTitle>
                        <EmptyDescription>
                            Ask Claude Code for one in a session in this repository.
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            )}
        </div>
    );
}

function DefinitionCard({ definition }: { definition: Definition }) {
    const { icon: Icon } = KINDS[definition.kind];
    const description = tellingDescription(definition);
    const highlights = highlightsOf(definition);
    return (
        <Card className="relative w-full [--card-spacing:--spacing(5)] hover:ring-2 hover:ring-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground">
            <CardHeader className="gap-2">
                <CardTitle className="flex items-center gap-2.5 font-semibold">
                    <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <h2 className="min-w-0 truncate">
                        <a
                            href={addressOf({ page: "definition", id: definition.id })}
                            className="outline-none after:absolute after:inset-0"
                        >
                            {definition.name}
                        </a>
                    </h2>
                </CardTitle>
                {description && (
                    <CardDescription className="line-clamp-3 leading-relaxed">
                        <InlineMarkdown text={description} hasLinks={false} />
                    </CardDescription>
                )}
            </CardHeader>
            {highlights.length > 0 && (
                <CardContent className="mt-auto">
                    <ul className="flex flex-wrap gap-1.5">
                        {highlights.map((highlight) => (
                            <li key={highlight} className="flex max-w-full">
                                <Badge variant="secondary" className="max-w-full shrink">
                                    <span className="truncate">{highlight}</span>
                                </Badge>
                            </li>
                        ))}
                    </ul>
                </CardContent>
            )}
        </Card>
    );
}
