import { Fragment } from "react";
import type { Crumb } from "@/app/crumbs";
import { useFactory } from "@/app/factory-context";
import { ThemeSwitch } from "@/app/theme-switch";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { addressOf, HOME } from "@/lib/routes";

export function TopBar({ crumbs }: { crumbs: Crumb[] }) {
    return (
        <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4">
            {/* On a touch screen it grows into the space around it, and not into the name of the page. */}
            <SidebarTrigger className="pointer-coarse:-mx-2" />
            <Breadcrumb className="min-w-0 flex-1">
                <BreadcrumbList className="flex-nowrap">
                    <CrumbTrail crumbs={crumbs} />
                </BreadcrumbList>
            </Breadcrumb>
            <ThemeSwitch />
        </header>
    );
}

function CrumbTrail({ crumbs }: { crumbs: Crumb[] }) {
    const factory = useFactory();
    const parents = [{ label: factory.name, address: addressOf(HOME) }, ...crumbs.slice(0, -1)];
    return (
        <>
            {parents.map(({ label, address }) => (
                <Fragment key={label}>
                    <BreadcrumbItem className="shrink-0">
                        <BreadcrumbLink
                            href={address}
                            className="rounded-sm pointer-coarse:py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                        >
                            {label}
                        </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                </Fragment>
            ))}
            <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="truncate">{crumbs.at(-1)?.label}</BreadcrumbPage>
            </BreadcrumbItem>
        </>
    );
}
