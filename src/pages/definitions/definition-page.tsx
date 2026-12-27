import { ChangeButton } from "@/app/change-button";
import { useFactory } from "@/app/factory-context";
import { InlineMarkdown } from "@/app/markdown";
import { PageTitle } from "@/app/page-title";
import { KINDS } from "@/lib/kinds";
import { definitionPrompt } from "@/lib/prompts";
import { findFile } from "@/lib/queries";
import { tellingDescription } from "@/lib/settings";
import { DefinitionFacts } from "@/pages/definitions/definition-facts";
import { DefinitionText } from "@/pages/definitions/definition-text";
import type { Definition } from "@/types";

export function DefinitionPage({ definition }: { definition: Definition }) {
    const factory = useFactory();
    const description = tellingDescription(definition);
    const source = findFile(factory, definition.path)?.content ?? definition.body;
    return (
        <div className="@container p-5 sm:p-7">
            <div className="mx-auto flex max-w-5xl flex-col gap-6">
                <DefinitionHeader definition={definition} description={description} />
                <div className="grid gap-6 @2xl:grid-cols-[minmax(0,1fr)_17rem] @4xl:gap-10">
                    <DefinitionText definition={definition} source={source} />
                    <DefinitionFacts definition={definition} />
                </div>
            </div>
        </div>
    );
}

interface DefinitionHeaderProps {
    definition: Definition;
    description: string | null;
}

function DefinitionHeader({ definition, description }: DefinitionHeaderProps) {
    const { icon: Icon, one } = KINDS[definition.kind];
    return (
        <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
                <Icon className="size-6 shrink-0 text-muted-foreground" aria-hidden />
                <PageTitle className="wrap-anywhere">{definition.name}</PageTitle>
                <span className="text-sm text-muted-foreground">{one}</span>
            </div>
            {description && (
                <p className="max-w-prose text-sm/relaxed text-muted-foreground">
                    <InlineMarkdown text={description} />
                </p>
            )}
            <ChangeButton prompt={definitionPrompt(definition)} />
        </div>
    );
}
