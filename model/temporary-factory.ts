import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { onTestFinished } from "vitest";
import type { Factory } from "../src/types.ts";
import { loadFactory } from "./load-factory.ts";

/** Content by path, both as they are in a repository. */
export type Files = Record<string, string | Uint8Array>;

/** The smallest blueprint without a problem. */
export const MINIMAL_BLUEPRINT = `
name: sample
stages:
  - { id: start, kind: start }
  - { id: end, kind: end }
transitions:
  - { from: start, to: end }
`;

/** Creates a repository with these files that is deleted after the test. */
export async function createRepository(files: Files): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), "factory-"));
    onTestFinished(() => rm(root, { recursive: true, force: true }));
    for (const [path, content] of Object.entries(files)) await writeInto(root, path, content);
    return root;
}

export async function writeInto(
    root: string,
    path: string,
    content: string | Uint8Array,
): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
}

/** Loads these files, together with a blueprint without problems unless they have their own. */
export async function loadFiles(files: Files): Promise<Factory> {
    return loadFactory(
        await createRepository({ ".claude/factory.yaml": MINIMAL_BLUEPRINT, ...files }),
    );
}

export async function loadBlueprint(blueprint: string, files: Files = {}): Promise<Factory> {
    return loadFiles({ ...files, ".claude/factory.yaml": blueprint });
}

/** An agent or a skill without a problem. */
export function markdown(name: string, body = "", moreFields = ""): string {
    return `---\nname: ${name}\ndescription: Does ${name}.\n${moreFields}---\n\n${body}`;
}
