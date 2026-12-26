import type { DefinitionId, Factory } from "../types.ts";

export interface DependencyGraphProps {
    factory: Factory;
    selected: DefinitionId | null;
    onSelect: (id: DefinitionId | null) => void;
}

export function DependencyGraph({ factory }: DependencyGraphProps) {
    return <div>{factory.dependencies.length}</div>;
}
