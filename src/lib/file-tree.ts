import type { FactoryFile } from "@/types";

export interface FileNode {
    type: "file";
    name: string;
    path: string;
}

export interface FolderNode {
    type: "folder";
    name: string;
    path: string;
    children: TreeNode[];
}

export type TreeNode = FileNode | FolderNode;

/** Folders come before files. Within each, the order of `files` is kept. */
export function treeOf(files: FactoryFile[]): TreeNode[] {
    const root: FolderNode = { type: "folder", name: "", path: "", children: [] };
    for (const { path } of files) {
        const names = path.split("/");
        const fileName = names.pop() ?? path;
        const folder = names.reduce(folderIn, root);
        folder.children.push({ type: "file", name: fileName, path });
    }
    return foldersFirst(root.children);
}

function folderIn(parent: FolderNode, name: string): FolderNode {
    const existing = parent.children.find(
        (child): child is FolderNode => child.type === "folder" && child.name === name,
    );
    if (existing) {
        return existing;
    }
    const path = parent.path === "" ? name : `${parent.path}/${name}`;
    const folder: FolderNode = { type: "folder", name, path, children: [] };
    parent.children.push(folder);
    return folder;
}

function foldersFirst(nodes: TreeNode[]): TreeNode[] {
    const folders = nodes
        .filter((node) => node.type === "folder")
        .map((folder) => ({ ...folder, children: foldersFirst(folder.children) }));
    return [...folders, ...nodes.filter((node) => node.type === "file")];
}
