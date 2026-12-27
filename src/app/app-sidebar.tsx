import { FolderIcon, NetworkIcon, TriangleAlertIcon, WorkflowIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useFactory } from "@/app/factory-context";
import { FactoryMark } from "@/app/factory-mark";
import {
    Sidebar,
    SidebarContent,
    SidebarGroup,
    SidebarGroupContent,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from "@/components/ui/sidebar";
import { KIND_ORDER, KINDS } from "@/lib/kinds";
import { definitionsOfKind } from "@/lib/queries";
import { addressOf, HOME, splitDefinitionId } from "@/lib/routes";
import type { Route } from "@/lib/routes";
import type { Factory } from "@/types";

interface Entry {
    label: string;
    icon: LucideIcon;
    route: Route;
    count?: number;
}

export function AppSidebar({ route }: { route: Route }) {
    const factory = useFactory();
    return (
        <Sidebar collapsible="icon">
            <SidebarHeader className="h-14 justify-center">
                <div className="flex items-center gap-2.5 px-2 text-base font-semibold group-data-[collapsible=icon]:px-1">
                    <FactoryMark className="size-6 shrink-0" />
                    <span className="truncate group-data-[collapsible=icon]:hidden">
                        {factory.name}
                    </span>
                </div>
            </SidebarHeader>
            <SidebarContent>
                <nav aria-label="Main">
                    <EntryGroup entries={entriesOf(factory)} route={route} />
                </nav>
            </SidebarContent>
        </Sidebar>
    );
}

function entriesOf(factory: Factory): Entry[] {
    const entries: Entry[] = [
        { label: "Blueprint", icon: WorkflowIcon, route: HOME },
        ...KIND_ORDER.map((kind) => ({
            label: KINDS[kind].many,
            icon: KINDS[kind].icon,
            route: { page: "definitions", kind } as const,
            count: definitionsOfKind(factory, kind).length,
        })),
        {
            label: "Dependencies",
            icon: NetworkIcon,
            route: { page: "dependencies", selected: null },
        },
        {
            label: "Files",
            icon: FolderIcon,
            route: { page: "files", path: null },
            count: factory.files.length,
        },
    ];
    const problems: Entry = {
        label: "Problems",
        icon: TriangleAlertIcon,
        route: { page: "problems" },
        count: factory.problems.length,
    };
    return factory.problems.length > 0 ? [...entries, problems] : entries;
}

function EntryGroup({ entries, route }: { entries: Entry[]; route: Route }) {
    return (
        <SidebarGroup>
            <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                    {entries.map((entry) => (
                        <SidebarEntry
                            key={entry.label}
                            entry={entry}
                            isActive={isWithin(route, entry.route)}
                        />
                    ))}
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    );
}

function SidebarEntry({ entry, isActive }: { entry: Entry; isActive: boolean }) {
    const { setOpenMobile } = useSidebar();
    const { label, icon: Icon, route, count } = entry;
    return (
        <SidebarMenuItem>
            <SidebarMenuButton
                isActive={isActive}
                tooltip={label}
                className="h-9 gap-2.5 pointer-coarse:min-h-touch data-active:bg-accent data-active:text-accent-foreground"
                render={
                    <a
                        href={addressOf(route)}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => setOpenMobile(false)}
                    >
                        <Icon />
                        <span>{label}</span>
                    </a>
                }
            />
            {count !== undefined && (
                <SidebarMenuBadge className="right-2 peer-data-active/menu-button:text-accent-foreground peer-data-[size=default]/menu-button:top-2 pointer-coarse:peer-data-[size=default]/menu-button:top-3">
                    {count}
                </SidebarMenuBadge>
            )}
        </SidebarMenuItem>
    );
}

function isWithin(route: Route, entry: Route): boolean {
    if (route.page === "definition" && entry.page === "definitions") {
        return splitDefinitionId(route.id).kind === entry.kind;
    }
    if (route.page === "definitions" && entry.page === "definitions") {
        return route.kind === entry.kind;
    }
    return route.page === entry.page;
}
