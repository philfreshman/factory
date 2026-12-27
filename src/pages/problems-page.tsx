import { useFactory } from "@/app/factory-context";
import { InlineMarkdown } from "@/app/markdown";
import { PageTitle } from "@/app/page-title";
import { TextLink } from "@/app/text-link";
import { findFile } from "@/lib/queries";
import { addressOf } from "@/lib/routes";
import type { Problem } from "@/types";

export function ProblemsPage() {
    const { problems } = useFactory();
    return (
        <div className="flex flex-col gap-6 p-5 sm:p-7">
            <div className="flex flex-col gap-2">
                <PageTitle>Problems</PageTitle>
                <p className="text-sm text-muted-foreground">
                    {problems.length > 0
                        ? "What is broken in the files of the factory."
                        : "Nothing is broken."}
                </p>
            </div>
            {problems.length > 0 && (
                <ul className="max-w-3xl divide-y rounded-xl border bg-card">
                    {problems.map((problem) => (
                        <li
                            key={`${problem.path} ${problem.message}`}
                            className="flex flex-col gap-1.5 px-5 py-4 text-sm/relaxed"
                        >
                            <p>
                                <InlineMarkdown text={problem.message} />
                            </p>
                            <ProblemPath problem={problem} />
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function ProblemPath({ problem: { path } }: { problem: Problem }) {
    const factory = useFactory();
    const className = "self-start font-mono text-xs text-muted-foreground wrap-anywhere";
    return findFile(factory, path) ? (
        <TextLink href={addressOf({ page: "files", path })} className={className}>
            {path}
        </TextLink>
    ) : (
        <span className={className}>{path}</span>
    );
}
