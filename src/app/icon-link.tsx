import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/app/button-link";

interface IconLinkProps {
    address: string;
    icon: LucideIcon;
    iconClassName?: string;
    isCurrent?: boolean;
    children: ReactNode;
}

/**
 * A link that takes a whole row, for lists of stages, definitions and files. The current one has an
 * outline as well, because the orange alone hardly differs from the gray or white behind it.
 */
export function IconLink({
    address,
    icon: Icon,
    iconClassName,
    isCurrent = false,
    children,
}: IconLinkProps) {
    return (
        <ButtonLink
            href={address}
            aria-current={isCurrent ? "page" : undefined}
            variant="ghost"
            size="sm"
            className="w-full min-w-0 justify-start focus-visible:ring-ring aria-[current=page]:border-selected aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
        >
            <Icon data-icon="inline-start" className={isCurrent ? undefined : iconClassName} />
            <span className="truncate">{children}</span>
        </ButtonLink>
    );
}
