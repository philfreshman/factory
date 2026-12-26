import { addressOf } from "@/lib/routes";
import type { Factory } from "@/types";

/** Which address belongs to a path or a command, as the texts of the factory write them. */
export type LinkTargets = Map<string, string>;

/** Holds the hooks without a script, and more than those. */
const SETTINGS_PATH = ".claude/settings.json";

export function linkTargetsOf(factory: Factory): LinkTargets {
    const targets: LinkTargets = new Map();
    for (const { path } of factory.files) {
        targets.set(path, addressOf({ page: "files", path }));
    }
    targets.set(
        factory.blueprintPath,
        addressOf({ page: "blueprint", view: "canvas", selection: null }),
    );
    for (const { id, kind, name, path } of factory.definitions) {
        const address = addressOf({ page: "definition", id });
        if (path !== SETTINGS_PATH) {
            targets.set(path, address);
        }
        if (kind === "skill") {
            targets.set(`/${name}`, address);
        }
    }
    return targets;
}

/**
 * Finds what a text means by `reference`. A skill names the files beside it relative to its own
 * folder, so that is tried as well.
 */
export function findTarget(
    targets: LinkTargets,
    reference: string,
    fromPath?: string,
): string | undefined {
    const direct = targets.get(reference);
    if (direct !== undefined || fromPath === undefined) {
        return direct;
    }
    return targets.get(resolvePath(fromPath, reference));
}

function resolvePath(fromPath: string, reference: string): string {
    const segments = fromPath.split("/").slice(0, -1);
    for (const segment of reference.split("/")) {
        if (segment === "..") {
            segments.pop();
        } else if (segment !== ".") {
            segments.push(segment);
        }
    }
    return segments.join("/");
}
