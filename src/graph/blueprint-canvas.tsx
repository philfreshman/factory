import type { BlueprintSelection, Factory } from "../types.ts";

export interface BlueprintCanvasProps {
    factory: Factory;
    selection: BlueprintSelection;
    onSelect: (selection: BlueprintSelection) => void;
}

export function BlueprintCanvas({ factory }: BlueprintCanvasProps) {
    return <div>{factory.name}</div>;
}
