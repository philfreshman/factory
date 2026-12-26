import { useFactory } from "@/app/factory-context";
import { NotFound } from "@/app/not-found";
import { KINDS } from "@/lib/kinds";
import { findDefinition, findFile, selectionExists } from "@/lib/queries";
import { splitDefinitionId } from "@/lib/routes";
import type { Route } from "@/lib/routes";
import { BlueprintPage } from "@/pages/blueprint/blueprint-page";
import { DefinitionPage } from "@/pages/definitions/definition-page";
import { DefinitionsPage } from "@/pages/definitions/definitions-page";
import { DependenciesPage } from "@/pages/dependencies-page";
import { FilesPage } from "@/pages/files-page";
import { ProblemsPage } from "@/pages/problems-page";
import type { DefinitionId } from "@/types";

export function Page({ route }: { route: Route }) {
    const factory = useFactory();
    switch (route.page) {
        case "blueprint":
            return selectionExists(factory, route.selection) ? (
                <BlueprintPage view={route.view} selection={route.selection} />
            ) : (
                <NotFound what={`${route.selection?.type} "${route.selection?.id}"`} />
            );
        case "definitions":
            return <DefinitionsPage kind={route.kind} />;
        case "definition": {
            const definition = findDefinition(factory, route.id);
            return definition ? (
                <DefinitionPage definition={definition} />
            ) : (
                <NotFound what={definitionInWords(route.id)} />
            );
        }
        case "dependencies":
            return route.selected === null || findDefinition(factory, route.selected) ? (
                <DependenciesPage selected={route.selected} />
            ) : (
                <NotFound what={definitionInWords(route.selected)} />
            );
        case "files": {
            const path = route.path ?? factory.blueprintPath;
            return route.path === null || findFile(factory, path) ? (
                <FilesPage path={path} />
            ) : (
                <NotFound what={`file "${path}"`} />
            );
        }
        case "problems":
            return <ProblemsPage />;
        case "unknown":
            return <NotFound what="page with this address" />;
    }
}

function definitionInWords(id: DefinitionId): string {
    const { kind, name } = splitDefinitionId(id);
    return `${KINDS[kind].one.toLowerCase()} "${name}"`;
}
