import { CodeView } from "@/app/code-view";
import { Markdown } from "@/app/markdown";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Definition } from "@/types";

/** The tab panel takes the focus, but by default doesn't show it. */
const VISIBLE_FOCUS =
    "rounded-xl focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-foreground";

const ACTIVE_TAB =
    "px-3 text-muted-foreground data-active:bg-primary data-active:text-primary-foreground dark:data-active:bg-primary dark:data-active:text-primary-foreground";

interface DefinitionTextProps {
    definition: Definition;
    source: string;
}

export function DefinitionText({ definition, source }: DefinitionTextProps) {
    if (definition.kind === "hook") {
        return <Source text={source} />;
    }
    return (
        <Tabs defaultValue="text" className="min-w-0 gap-4">
            <TabsList
                aria-label="Show as"
                className="group-data-horizontal/tabs:h-9 pointer-coarse:group-data-horizontal/tabs:h-fit"
            >
                <TabsTrigger value="text" className={ACTIVE_TAB}>
                    Text
                </TabsTrigger>
                <TabsTrigger value="source" className={ACTIVE_TAB}>
                    Source
                </TabsTrigger>
            </TabsList>
            <TabsContent value="text" className={VISIBLE_FOCUS}>
                <div className="rounded-xl border bg-card p-5 sm:p-6">
                    <Markdown text={definition.body} fromPath={definition.path} />
                </div>
            </TabsContent>
            <TabsContent value="source" className={VISIBLE_FOCUS}>
                <Source text={source} />
            </TabsContent>
        </Tabs>
    );
}

function Source({ text }: { text: string }) {
    return (
        <div className="min-w-0 self-start overflow-hidden rounded-xl border bg-card">
            <CodeView text={text} />
        </div>
    );
}
