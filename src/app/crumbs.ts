import { KINDS } from "@/lib/kinds";
import { findTransition, stageLabel, transitionLabel } from "@/lib/queries";
import { addressOf, HOME, splitDefinitionId } from "@/lib/routes";
import type { Route } from "@/lib/routes";
import type { BlueprintSelection, Factory } from "@/types";

export interface Crumb {
    label: string;
    address: string;
}

/** Where a route is, from the page down to what is selected on it. */
export function crumbsOf(factory: Factory, route: Route): Crumb[] {
    switch (route.page) {
        case "blueprint":
            return withSelected(
                { label: "Blueprint", address: addressOf(HOME) },
                selectionLabel(factory, route.selection),
                route,
            );
        case "definitions":
            return [{ label: KINDS[route.kind].many, address: addressOf(route) }];
        case "definition": {
            const { kind, name } = splitDefinitionId(route.id);
            const list = addressOf({ page: "definitions", kind });
            return withSelected({ label: KINDS[kind].many, address: list }, name, route);
        }
        case "dependencies":
            return withSelected(
                {
                    label: "Dependencies",
                    address: addressOf({ page: "dependencies", selected: null }),
                },
                route.selected && splitDefinitionId(route.selected).name,
                route,
            );
        case "files":
            return withSelected(
                { label: "Files", address: addressOf({ page: "files", path: null }) },
                route.path && fileNameOf(route.path),
                route,
            );
        case "problems":
            return [{ label: "Problems", address: addressOf(route) }];
        case "unknown":
            return [{ label: "Not found", address: route.address }];
    }
}

/** The page itself shows the whole path. */
function fileNameOf(path: string): string {
    return path.slice(path.lastIndexOf("/") + 1);
}

function withSelected(page: Crumb, label: string | null, route: Route): Crumb[] {
    return label === null ? [page] : [page, { label, address: addressOf(route) }];
}

function selectionLabel(factory: Factory, selection: BlueprintSelection): string | null {
    if (selection?.type === "stage") {
        return stageLabel(factory, selection.id);
    }
    if (selection?.type === "transition") {
        const transition = findTransition(factory, selection.id);
        return transition ? transitionLabel(factory, transition) : selection.id;
    }
    return null;
}
