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

/** A link that takes a whole row, for lists of stages, definitions and files. */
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
            variant={isCurrent ? "secondary" : "ghost"}
            size="sm"
            className="w-full min-w-0 justify-start"
        >
            <Icon data-icon="inline-start" className={iconClassName} />
            <span className="truncate">{children}</span>
        </ButtonLink>
    );
}
