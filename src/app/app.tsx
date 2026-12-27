import { useMemo } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { AppSidebar } from "@/app/app-sidebar";
import { crumbsOf } from "@/app/crumbs";
import { FactoryProvider } from "@/app/factory-context";
import { SidePanelProvider } from "@/app/side-panel-context";
import { TopBar } from "@/app/top-bar";
import { useJev } from "@/app/use-jev";
import { useDocumentTitle, useFocusOnPageChange } from "@/app/use-page-change";
import { useRememberedOpen } from "@/app/use-remembered-open";
import { useRoute } from "@/app/use-route";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { withJev } from "@/lib/jev";
import { addressOf } from "@/lib/routes";
import type { Route } from "@/lib/routes";
import { Page } from "@/pages/page";
import type { Factory } from "@/types";

/** The collapsed width follows the spacing, so that the icons stay in the middle. */
const SIDEBAR_WIDTHS = {
    "--sidebar-width": "14rem",
    "--sidebar-width-icon": "calc(var(--spacing) * 12)",
} as CSSProperties;

/** Below this width the open sidebar leaves too little room for the page. */
const WIDE_ENOUGH_FOR_SIDEBAR = 1152;

const SIDEBAR_KEY = "factory-sidebar";

export function App({ factory: writtenFactory }: { factory: Factory }) {
    const [isJevOn, setIsJevOn] = useJev();
    const factory = useMemo(() => withJev(writtenFactory, isJevOn), [writtenFactory, isJevOn]);
    const route = useRoute();
    const crumbs = crumbsOf(factory, route);
    const page = pageKeyOf(route);
    const main = useFocusOnPageChange(page);
    const [isSidebarOpen, setIsSidebarOpen] = useRememberedOpen(
        SIDEBAR_KEY,
        window.innerWidth >= WIDE_ENOUGH_FOR_SIDEBAR,
    );
    useDocumentTitle(`${crumbs.at(-1)?.label} · ${factory.name}`);
    const skipToMain = (event: MouseEvent) => {
        // Following the link would replace the address of the page.
        event.preventDefault();
        main.current?.focus();
    };
    return (
        <FactoryProvider factory={factory} isJevOn={isJevOn}>
            <TooltipProvider>
                <SidebarProvider
                    className="h-svh"
                    style={SIDEBAR_WIDTHS}
                    open={isSidebarOpen}
                    onOpenChange={setIsSidebarOpen}
                >
                    <a
                        href="#main"
                        onClick={skipToMain}
                        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
                    >
                        Skip to the page
                    </a>
                    <AppSidebar route={route} />
                    <div className="flex min-w-0 flex-1 flex-col">
                        <TopBar crumbs={crumbs} onJevChange={setIsJevOn} />
                        <SidePanelProvider route={route}>
                            <main
                                key={page}
                                ref={main}
                                tabIndex={-1}
                                className="min-h-0 flex-1 overflow-auto outline-none"
                            >
                                <Page route={route} />
                            </main>
                        </SidePanelProvider>
                    </div>
                </SidebarProvider>
            </TooltipProvider>
        </FactoryProvider>
    );
}

/** What is selected on a page is no page of its own: the page stays, with its scroll position. */
function pageKeyOf(route: Route): string {
    return route.page === "definition" || route.page === "definitions"
        ? addressOf(route)
        : route.page;
}
