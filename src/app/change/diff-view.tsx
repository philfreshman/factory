import { Badge } from "@/components/ui/badge";
import { parseDiff } from "@/lib/diff";
import type { DiffFile, DiffLineKind } from "@/lib/diff";
import { cn } from "@/lib/utils";

const LINE_STYLES: Record<DiffLineKind, string> = {
    added: "bg-stage-green/15",
    removed: "bg-destructive/15",
    same: "",
    place: "bg-muted text-muted-foreground",
};

export function DiffView({ diff }: { diff: string }) {
    return (
        <ul aria-label="Changed files" className="flex flex-col gap-3">
            {parseDiff(diff).map((file) => (
                <li key={file.path} className="overflow-hidden rounded-lg border">
                    <DiffFileView file={file} />
                </li>
            ))}
        </ul>
    );
}

function DiffFileView({ file: { path, change, lines } }: { file: DiffFile }) {
    return (
        <>
            <div className="flex items-center gap-2 border-b bg-muted/50 px-3 py-2">
                <h3 className="min-w-0 font-mono text-xs font-medium wrap-anywhere">{path}</h3>
                {change !== "changed" && <Badge variant="secondary">{change}</Badge>}
            </div>
            <pre className="font-mono text-xs/5">
                <code>
                    {lines.map(({ kind, text }, index) => (
                        <span
                            // Lines are never reordered, and two can be equal.
                            // oxlint-disable-next-line react/no-array-index-key
                            key={index}
                            className={cn(
                                "block px-3 wrap-anywhere whitespace-pre-wrap",
                                LINE_STYLES[kind],
                            )}
                        >
                            {`${text}\n`}
                        </span>
                    ))}
                </code>
            </pre>
        </>
    );
}
