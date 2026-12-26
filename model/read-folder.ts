import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { PLUGIN_FOLDER } from "../src/plugin-names.ts";
import type { FactoryFile } from "../src/types.ts";
import { isPersonal } from "./paths.ts";
import { comparePaths, errorText, type Report } from "./report.ts";

export interface FactoryFolder {
    /** Every text file, sorted by path. */
    files: FactoryFile[];
    /** Everything that exists, also folders and files that aren't text. */
    paths: Set<string>;
}

interface Walk extends FactoryFolder {
    /** The real path of `plugin/`. Nothing outside of it is read. */
    boundary: string;
    report: Report;
}

interface Entry {
    realPath: string;
    /** Path from the root of the repository, with `/`. */
    path: string;
}

const NOT_FOUND = "ENOENT";

export async function readFactoryFolder(root: string, report: Report): Promise<FactoryFolder> {
    const files: FactoryFile[] = [];
    const paths = new Set<string>();
    const boundary = await resolvePath(join(root, PLUGIN_FOLDER));
    if (boundary !== undefined) {
        const folder = { realPath: boundary, path: PLUGIN_FOLDER };
        await readEntry({ files, paths, boundary, report }, folder, []);
    }
    return { files: files.toSorted(comparePaths), paths };
}

async function readEntry(walk: Walk, entry: Entry, parents: string[]): Promise<void> {
    walk.paths.add(entry.path);
    try {
        const info = await stat(entry.realPath);
        if (info.isDirectory()) await readSubfolder(walk, entry, parents);
        // A pipe or a socket would block the reader forever.
        else if (info.isFile()) await readTextFile(walk, entry);
    } catch (error) {
        // A file can disappear while the folder is read.
        if (isNotFound(error)) walk.paths.delete(entry.path);
        else
            walk.report(
                entry.path,
                `This can't be read, so check its permissions: ${errorText(error)}`,
            );
    }
}

async function readSubfolder(walk: Walk, folder: Entry, parents: string[]): Promise<void> {
    // A link to a folder above would never end.
    if (parents.includes(folder.realPath)) return;
    for (const name of await readdir(folder.realPath)) {
        const path = `${folder.path}/${name}`;
        if (isPersonal(path)) continue;
        const realPath = await resolvePath(join(folder.realPath, name));
        if (realPath === undefined) {
            walk.report(path, "This link leads to nothing. Correct or delete it.");
        } else if (!isInside(walk.boundary, realPath)) {
            walk.paths.add(path);
            walk.report(
                path,
                `This link leads out of \`${PLUGIN_FOLDER}/\` and isn't followed. Replace it with the files.`,
            );
        } else if (!isPersonal(pathInRepository(walk.boundary, realPath))) {
            await readEntry(walk, { realPath, path }, [...parents, folder.realPath]);
        }
    }
}

async function readTextFile(walk: Walk, file: Entry): Promise<void> {
    const content = decodeText(await readFile(file.realPath));
    if (content !== undefined) walk.files.push({ path: file.path, content });
}

function decodeText(bytes: Uint8Array): string | undefined {
    if (bytes.includes(0)) return undefined;
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        return undefined;
    }
}

async function resolvePath(path: string): Promise<string | undefined> {
    try {
        return await realpath(path);
    } catch {
        return undefined;
    }
}

function isInside(folder: string, path: string): boolean {
    return path === folder || path.startsWith(folder + sep);
}

function pathInRepository(boundary: string, realPath: string): string {
    return [PLUGIN_FOLDER, ...relative(boundary, realPath).split(sep)].join("/");
}

function isNotFound(error: unknown): boolean {
    return error instanceof Error && "code" in error && error.code === NOT_FOUND;
}
