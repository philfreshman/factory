import { useMemo, useSyncExternalStore } from "react";
import { addressOf, routeOf } from "@/lib/routes";
import type { Route } from "@/lib/routes";
import type { BlueprintSelection } from "@/types";

function subscribe(onChange: () => void): () => void {
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
}

export function useRoute(): Route {
    const address = useSyncExternalStore(subscribe, () => window.location.hash);
    return useMemo(() => routeOf(address), [address]);
}

export function navigate(route: Route): void {
    window.location.hash = addressOf(route);
}

/** Addresses on the blueprint page. While it shows its source, following them doesn't change that. */
export function useBlueprintAddress(): (selection: BlueprintSelection) => string {
    const route = useRoute();
    const view = route.page === "blueprint" ? route.view : "canvas";
    return (selection) => addressOf({ page: "blueprint", view, selection });
}
