import { Fragment } from "react";
import { ChangeStatusButton } from "@/app/change/change-status-button";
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
        <header className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
            <SidebarTrigger />
            <Breadcrumb className="min-w-0 flex-1">
                <BreadcrumbList className="flex-nowrap">
                    <CrumbTrail crumbs={crumbs} />
                </BreadcrumbList>
            </Breadcrumb>
            <ChangeStatusButton />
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
                            className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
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
