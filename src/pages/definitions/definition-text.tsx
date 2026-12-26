import { CodeView } from "@/app/code-view";
import { Markdown } from "@/app/markdown";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Definition } from "@/types";

/** The tab panel takes the focus, but by default doesn't show it. */
const VISIBLE_FOCUS =
    "rounded-sm focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-foreground";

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
            <TabsList aria-label="Show as">
                <TabsTrigger value="text">Text</TabsTrigger>
                <TabsTrigger value="source">Source</TabsTrigger>
            </TabsList>
            <TabsContent value="text" className={VISIBLE_FOCUS}>
                <Markdown text={definition.body} fromPath={definition.path} />
            </TabsContent>
            <TabsContent value="source" className={VISIBLE_FOCUS}>
                <Source text={source} />
            </TabsContent>
        </Tabs>
    );
}

function Source({ text }: { text: string }) {
    return (
        <div className="min-w-0 self-start overflow-hidden rounded-lg border bg-card">
            <CodeView text={text} />
        </div>
    );
}
