import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { linkTargetsOf } from "@/lib/link-targets";
import type { LinkTargets } from "@/lib/link-targets";
import type { Factory } from "@/types";

interface FactoryContextValue {
    factory: Factory;
    linkTargets: LinkTargets;
    isJevOn: boolean;
}

const FactoryContext = createContext<FactoryContextValue | null>(null);

interface FactoryProviderProps {
    factory: Factory;
    /** Whether the texts of the factory say what is different with Jev. */
    isJevOn: boolean;
    children: ReactNode;
}

export function FactoryProvider({ factory, isJevOn, children }: FactoryProviderProps) {
    const linkTargets = useMemo(() => linkTargetsOf(factory), [factory]);
    const value = useMemo(
        () => ({ factory, linkTargets, isJevOn }),
        [factory, linkTargets, isJevOn],
    );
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

export function useIsJevOn(): boolean {
    return useFactoryContext().isJevOn;
}
