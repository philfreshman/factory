import type { BlueprintSelection, DefinitionId, DefinitionKind } from "@/types";

export type BlueprintView = "canvas" | "source";

export type Route =
    | { page: "blueprint"; view: BlueprintView; selection: BlueprintSelection }
    | { page: "definitions"; kind: DefinitionKind }
    | { page: "definition"; id: DefinitionId }
    | { page: "dependencies"; selected: DefinitionId | null }
    | { page: "files"; path: string | null }
    | { page: "problems" }
    | { page: "unknown"; address: string };

export const HOME: Route = { page: "blueprint", view: "canvas", selection: null };

const SOURCE_QUERY = "view=source";

const SEGMENT_OF_KIND: Record<DefinitionKind, string> = {
    agent: "agents",
    skill: "skills",
    rule: "rules",
    hook: "hooks",
};

const KIND_OF_SEGMENT = new Map(
    (Object.keys(SEGMENT_OF_KIND) as DefinitionKind[]).map((kind) => [SEGMENT_OF_KIND[kind], kind]),
);

export function definitionId(kind: DefinitionKind, name: string): DefinitionId {
    return `${kind}:${name}`;
}

export function splitDefinitionId(id: DefinitionId): { kind: DefinitionKind; name: string } {
    const colon = id.indexOf(":");
    return { kind: id.slice(0, colon) as DefinitionKind, name: id.slice(colon + 1) };
}

/** The address of a route, ready for an `href`. */
export function addressOf(route: Route): string {
    switch (route.page) {
        case "blueprint":
            return blueprintAddress(route.view, route.selection);
        case "definitions":
            return toAddress([SEGMENT_OF_KIND[route.kind]]);
        case "definition":
            return toAddress(definitionSegments(route.id));
        case "dependencies":
            return toAddress([
                "dependencies",
                ...(route.selected ? definitionSegments(route.selected) : []),
            ]);
        case "files":
            return toAddress(["files", ...(route.path?.split("/") ?? [])]);
        case "problems":
            return toAddress(["problems"]);
        case "unknown":
            return route.address;
    }
}

function blueprintAddress(view: BlueprintView, selection: BlueprintSelection): string {
    const path = toAddress(["blueprint", ...(selection ? [selection.type, selection.id] : [])]);
    return view === "source" ? `${path}?${SOURCE_QUERY}` : path;
}

function definitionSegments(id: DefinitionId): string[] {
    const { kind, name } = splitDefinitionId(id);
    return [SEGMENT_OF_KIND[kind], name];
}

function toAddress(segments: string[]): string {
    return `#/${segments.map(encodeURIComponent).join("/")}`;
}

/** Reads `location.hash`. No hash at all is the home page. */
export function routeOf(address: string): Route {
    const [path = "", query] = address.replace(/^#?\/?/, "").split("?");
    const segments = decodeSegments(path);
    const unknown: Route = { page: "unknown", address };
    if (!segments) {
        return unknown;
    }
    const [first, ...rest] = segments;
    switch (first) {
        case undefined:
            return HOME;
        case "blueprint":
            return blueprintRoute(rest, query) ?? unknown;
        case "dependencies":
            return dependenciesRoute(rest) ?? unknown;
        case "files":
            return { page: "files", path: rest.join("/") || null };
        case "problems":
            return rest.length === 0 ? { page: "problems" } : unknown;
        default:
            return definitionRoute(segments) ?? unknown;
    }
}

function decodeSegments(path: string): string[] | null {
    try {
        return path
            .split("/")
            .filter((segment) => segment !== "")
            .map(decodeURIComponent);
    } catch {
        // A lone `%`, for example in an address typed by hand.
        return null;
    }
}

function blueprintRoute(segments: string[], query: string | undefined): Route | null {
    const view = query === SOURCE_QUERY ? "source" : "canvas";
    const [type, id] = segments;
    if (type === undefined) {
        return { page: "blueprint", view, selection: null };
    }
    if ((type !== "stage" && type !== "transition") || id === undefined || segments.length > 2) {
        return null;
    }
    return { page: "blueprint", view, selection: { type, id } };
}

function dependenciesRoute(segments: string[]): Route | null {
    if (segments.length === 0) {
        return { page: "dependencies", selected: null };
    }
    const id = definitionIdOf(segments);
    return id ? { page: "dependencies", selected: id } : null;
}

function definitionRoute(segments: string[]): Route | null {
    const kind = KIND_OF_SEGMENT.get(segments[0] ?? "");
    if (kind && segments.length === 1) {
        return { page: "definitions", kind };
    }
    const id = definitionIdOf(segments);
    return id ? { page: "definition", id } : null;
}

function definitionIdOf(segments: string[]): DefinitionId | null {
    const [segment = "", name] = segments;
    const kind = KIND_OF_SEGMENT.get(segment);
    return kind && name !== undefined && segments.length === 2 ? definitionId(kind, name) : null;
}
