import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { linkTargetsOf } from "@/lib/link-targets";
import type { LinkTargets } from "@/lib/link-targets";
import type { Factory } from "@/types";

interface FactoryContextValue {
    factory: Factory;
    linkTargets: LinkTargets;
}

const FactoryContext = createContext<FactoryContextValue | null>(null);

export function FactoryProvider({ factory, children }: { factory: Factory; children: ReactNode }) {
    const value = useMemo(() => ({ factory, linkTargets: linkTargetsOf(factory) }), [factory]);
    return <FactoryContext value={value}>{children}</FactoryContext>;
}

function useFactoryContext(): FactoryContextValue {
    const value = useContext(FactoryContext);
    if (!value) {
        throw new Error("There is no FactoryProvider above this component.");
    }
    return value;
}

export function useFactory(): Factory {
    return useFactoryContext().factory;
}

export function useLinkTargets(): LinkTargets {
    return useFactoryContext().linkTargets;
}
