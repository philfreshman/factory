import type { Node, NodeProps } from "@xyflow/react";
import { cn } from "@/lib/utils";
import { findIntegration } from "./integration-icons";
import { INTEGRATION_ICON_GAP, INTEGRATION_ICON_SIZE } from "./sizes";

export type IntegrationsNode = Node<{ integrations: string[] }, "integrations">;

const ICON_COLOR = new Map([["claude-code", "text-stage-orange"]]);

export function IntegrationsNodeView({ data }: NodeProps<IntegrationsNode>) {
    return (
        <div className="flex size-full items-center">
            <ul className="flex shrink-0" style={{ gap: INTEGRATION_ICON_GAP }}>
                {data.integrations.map((id) => (
                    <li key={id}>
                        <IntegrationIcon id={id} />
                    </li>
                ))}
            </ul>
            <span aria-hidden className="mx-1 grow border-t border-dotted border-edge" />
        </div>
    );
}

function IntegrationIcon({ id }: { id: string }) {
    const { name, Icon } = findIntegration(id);
    return (
        <span
            title={name}
            className={cn(
                "grid place-items-center rounded-full border border-edge/40 bg-card text-foreground",
                ICON_COLOR.get(id),
            )}
            style={{ width: INTEGRATION_ICON_SIZE, height: INTEGRATION_ICON_SIZE }}
        >
            <Icon aria-hidden className="size-3.5" />
            <span className="sr-only">{name}</span>
        </span>
    );
}
