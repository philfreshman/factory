import { relative, resolve, sep } from "node:path";
import type { Plugin, ViteDevServer } from "vite";
import { PLUGIN_FOLDER } from "../src/plugin-names.ts";
import type { Factory } from "../src/types.ts";
import { loadFactory } from "./load-factory.ts";
import { isInFolder, isPersonal, WORKTREES_FOLDER } from "./paths.ts";

const MODULE_ID = "virtual:factory";
/** The `\0` keeps other plugins away from a module that isn't a file. */
const RESOLVED_MODULE_ID = `\0${MODULE_ID}`;
/** Git and editors change several files at once. */
const RELOAD_DELAY_MS = 100;

/** Serves the factory of `root` as `virtual:factory`, and updates the page when a file changes. */
export function factoryPlugin(root: string): Plugin {
    let reloadTimer: NodeJS.Timeout | undefined;
    // Not a glob for any folder: `root` can be a worktree itself.
    const isInWorktree = (path: string): boolean =>
        isInFolder(pathInRepository(root, path), WORKTREES_FOLDER);
    return {
        name: "factory",
        // A worktree is a whole copy of the repository, too much to watch.
        config: () => ({ server: { watch: { ignored: [isInWorktree] } } }),
        resolveId: (id) => (id === MODULE_ID ? RESOLVED_MODULE_ID : undefined),
        load: async (id) =>
            id === RESOLVED_MODULE_ID ? toModule(await loadFactory(root)) : undefined,
        configureServer(server) {
            server.watcher.add(resolve(root, PLUGIN_FOLDER));
            server.watcher.on("all", (_event, changedPath) => {
                if (!isFactoryPath(root, changedPath)) return;
                clearTimeout(reloadTimer);
                reloadTimer = setTimeout(() => void reloadFactory(server), RELOAD_DELAY_MS);
            });
        },
        buildEnd: () => clearTimeout(reloadTimer),
    };
}

/** `JSON.parse` takes any key as data, while an object literal gives `__proto__` a meaning. */
export function toModule(factory: Factory): string {
    const json = JSON.stringify(JSON.stringify(factory));
    // `</script>` would end the script if a build puts the code into the page.
    return `export default JSON.parse(${json.replaceAll("<", "\\u003C")});`;
}

function isFactoryPath(root: string, changedPath: string): boolean {
    const path = pathInRepository(root, changedPath);
    return isInFolder(path, PLUGIN_FOLDER) && !isPersonal(path);
}

function pathInRepository(root: string, path: string): string {
    return relative(resolve(root), resolve(root, path)).split(sep).join("/");
}

async function reloadFactory(server: ViteDevServer): Promise<void> {
    for (const environment of Object.values(server.environments)) {
        const module = environment.moduleGraph.getModuleById(RESOLVED_MODULE_ID);
        if (module) await environment.reloadModule(module);
    }
}
