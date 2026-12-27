import { ChevronRightIcon, FileIcon } from "lucide-react";
import { CodeView } from "@/app/code-view";
import { useFactory } from "@/app/factory-context";
import { DefinitionLink } from "@/app/factory-links";
import { IconLink } from "@/app/icon-link";
import { PageTitle } from "@/app/page-title";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { treeOf } from "@/lib/file-tree";
import type { FolderNode, TreeNode } from "@/lib/file-tree";
import { findFile } from "@/lib/queries";
import { addressOf } from "@/lib/routes";
import { BLUEPRINT_ID } from "@/types";
import type { Factory, FactoryFile } from "@/types";

export function FilesPage({ path }: { path: string }) {
    const factory = useFactory();
    const file = findFile(factory, path);
    return (
        <div className="flex h-full max-md:flex-col">
            <nav
                aria-label="Files"
                className="shrink-0 overflow-y-auto p-2 max-md:max-h-2/5 max-md:border-b md:w-64 md:border-r"
            >
                <NodeList nodes={treeOf(factory.files)} shownPath={path} />
            </nav>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-card">
                <FileHeader path={path} />
                {/* The key brings a new file up at its first line. */}
                {file && <FileContent key={path} file={file} />}
            </div>
        </div>
    );
}

function NodeList({ nodes, shownPath }: { nodes: TreeNode[]; shownPath: string }) {
    return (
        <ul>
            {nodes.map((node) => (
                <li key={node.path}>
                    {node.type === "folder" ? (
                        <Folder folder={node} shownPath={shownPath} />
                    ) : (
                        <IconLink
                            address={addressOf({ page: "files", path: node.path })}
                            icon={FileIcon}
                            iconClassName="text-muted-foreground"
                            isCurrent={node.path === shownPath}
                        >
                            {node.name}
                        </IconLink>
                    )}
                </li>
            ))}
        </ul>
    );
}

function Folder({ folder, shownPath }: { folder: FolderNode; shownPath: string }) {
    return (
        <Collapsible defaultOpen>
            <CollapsibleTrigger
                render={
                    <Button
                        variant="ghost"
                        className="group w-full justify-start aria-expanded:bg-transparent aria-expanded:hover:bg-muted"
                    />
                }
            >
                <ChevronRightIcon
                    data-icon="inline-start"
                    className="text-muted-foreground group-aria-expanded:rotate-90"
                />
                <span className="truncate">{folder.name}</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="pl-4">
                <NodeList nodes={folder.children} shownPath={shownPath} />
            </CollapsibleContent>
        </Collapsible>
    );
}

function FileHeader({ path }: { path: string }) {
    const factory = useFactory();
    const describes = describedBy(factory, path);
    return (
        <div className="flex min-h-12 shrink-0 items-center gap-3 border-b px-5 py-2">
            <PageTitle className="min-w-0 flex-1 font-mono text-sm font-normal tracking-normal wrap-anywhere">
                {path}
            </PageTitle>
            {describes && (
                <div className="shrink-0">
                    <DefinitionLink id={describes} />
                </div>
            )}
        </div>
    );
}

/** The page of the app that shows this file as what it is, and not as text. */
function describedBy(factory: Factory, path: string) {
    return path === factory.blueprintPath
        ? BLUEPRINT_ID
        : factory.definitions.find((definition) => definition.path === path)?.id;
}

function FileContent({ file }: { file: FactoryFile }) {
    return (
        // Focusable, so that the arrow keys can scroll it.
        <section
            aria-label={`Content of ${file.path}`}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-foreground"
        >
            <CodeView text={file.content} />
        </section>
    );
}
