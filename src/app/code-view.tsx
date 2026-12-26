/** Plain text with line numbers. The numbers are drawn by CSS, so copying takes only the text. */
export function CodeView({ text }: { text: string }) {
    const lines = text.replace(/\n$/, "").split("\n");
    return (
        <pre className="py-3 font-mono text-xs/5 [counter-reset:line]">
            <code>
                {lines.map((line, index) => (
                    <span
                        // Lines are never reordered, and two can be equal.
                        // oxlint-disable-next-line react/no-array-index-key
                        key={index}
                        className="grid grid-cols-[3.5rem_minmax(0,1fr)] pr-4 before:pr-4 before:text-right before:text-muted-foreground before:content-[counter(line)] before:select-none before:[counter-increment:line]"
                    >
                        <span className="wrap-anywhere whitespace-pre-wrap">{`${line}\n`}</span>
                    </span>
                ))}
            </code>
        </pre>
    );
}
