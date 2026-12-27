import { createContext, isValidElement, useContext, useMemo } from "react";
import type { ComponentProps, ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useLinkTargets } from "@/app/factory-context";
import { TextLink } from "@/app/text-link";
import { findTarget } from "@/lib/link-targets";

const PLUGINS = [remarkGfm];

const EXTERNAL_LINK = /^https?:\/\//;

interface MarkdownPlace {
    /** The file that the text comes from. Paths in it can be relative to that file. */
    fromPath?: string;
    /** Off inside of something that is a link itself. */
    hasLinks: boolean;
}

const MarkdownPlaceContext = createContext<MarkdownPlace>({ hasLinks: true });

/** The text of a file. Its headings are one level lower, because the page has its own title. */
export function Markdown({ text, fromPath }: { text: string; fromPath: string }) {
    const place = useMemo(() => ({ fromPath, hasLinks: true }), [fromPath]);
    return (
        <MarkdownPlaceContext value={place}>
            <div className="flex flex-col gap-4 text-sm/relaxed wrap-anywhere">
                <ReactMarkdown remarkPlugins={PLUGINS} components={BLOCK_COMPONENTS}>
                    {text}
                </ReactMarkdown>
            </div>
        </MarkdownPlaceContext>
    );
}

/** One sentence or two, such as a description, without a block of its own around them. */
export function InlineMarkdown({ text, hasLinks = true }: { text: string; hasLinks?: boolean }) {
    const place = useMemo(() => ({ hasLinks }), [hasLinks]);
    return (
        <MarkdownPlaceContext value={place}>
            <ReactMarkdown
                allowedElements={["p", "code", "em", "strong", "a"]}
                unwrapDisallowed
                components={INLINE_COMPONENTS}
            >
                {text}
            </ReactMarkdown>
        </MarkdownPlaceContext>
    );
}

function useTarget(reference: string): string | undefined {
    const { fromPath, hasLinks } = useContext(MarkdownPlaceContext);
    const targets = useLinkTargets();
    return hasLinks ? findTarget(targets, reference, fromPath) : undefined;
}

function InlineCode({ children }: { children?: ReactNode }) {
    const target = useTarget(String(children));
    const code = (
        <code className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[0.9em]">{children}</code>
    );
    return target === undefined ? code : <TextLink href={target}>{code}</TextLink>;
}

function MarkdownLink({ href = "", children }: ComponentProps<"a">) {
    const target = useTarget(href);
    const { hasLinks } = useContext(MarkdownPlaceContext);
    if (target !== undefined) {
        return <TextLink href={target}>{children}</TextLink>;
    }
    if (hasLinks && EXTERNAL_LINK.test(href)) {
        return (
            <TextLink href={href} target="_blank" rel="noreferrer">
                {children}
            </TextLink>
        );
    }
    // A link to a file that the factory doesn't have would only lead to "not found".
    return children;
}

function CodeBlock({ children }: { children?: ReactNode }) {
    // The child is the element for inline code, which would look for a link in the whole block.
    const text = isValidElement<{ children?: ReactNode }>(children)
        ? children.props.children
        : children;
    return (
        <pre className="rounded-lg border bg-muted/50 p-4 font-mono text-xs/5 wrap-anywhere whitespace-pre-wrap">
            <code>{text}</code>
        </pre>
    );
}

const INLINE_COMPONENTS: Components = {
    p: ({ children }) => children,
    code: ({ children }) => <InlineCode>{children}</InlineCode>,
    a: ({ href, children }) => <MarkdownLink href={href}>{children}</MarkdownLink>,
};

const BLOCK_COMPONENTS: Components = {
    code: INLINE_COMPONENTS.code,
    a: INLINE_COMPONENTS.a,
    pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
    h1: ({ children }) => <h2 className="text-xl font-semibold">{children}</h2>,
    h2: ({ children }) => <h3 className="mt-4 text-lg font-semibold">{children}</h3>,
    h3: ({ children }) => <h4 className="mt-2 text-base font-semibold">{children}</h4>,
    h4: ({ children }) => <h5 className="font-medium">{children}</h5>,
    ul: ({ children }) => (
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-muted-foreground">
            {children}
        </ul>
    ),
    ol: ({ children, start }) => (
        <ol
            start={start}
            className="flex list-decimal flex-col gap-2 pl-5 marker:text-muted-foreground"
        >
            {children}
        </ol>
    ),
    // A real image would make the page call another host.
    img: ({ alt }) => alt,
    // The box of a task list, without looking like one to click.
    input: ({ checked }) => (checked ? "☑" : "☐"),
    blockquote: ({ children }) => (
        <blockquote className="border-l-2 pl-3 text-muted-foreground">{children}</blockquote>
    ),
    table: ({ children }) => (
        <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left wrap-normal">{children}</table>
        </div>
    ),
    th: ({ children }) => (
        <th scope="col" className="border-b bg-muted/50 px-4 py-2 font-medium">
            {children}
        </th>
    ),
    td: ({ children }) => (
        <td className="border-b px-4 py-2 align-top in-[tr:last-child]:border-b-0">{children}</td>
    ),
};
