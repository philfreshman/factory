import { SearchXIcon } from "lucide-react";
import { ButtonLink } from "@/app/button-link";
import { PageTitle } from "@/app/page-title";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
} from "@/components/ui/empty";
import { addressOf, HOME } from "@/lib/routes";

export function NotFound({ what }: { what: string }) {
    return (
        <Empty className="h-full">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <SearchXIcon />
                </EmptyMedia>
                <PageTitle>Nothing at this address</PageTitle>
                <EmptyDescription>
                    The factory has no {what}. It may have been renamed or removed.
                </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
                <ButtonLink href={addressOf(HOME)} variant="outline" className="bg-card">
                    Go to the blueprint
                </ButtonLink>
            </EmptyContent>
        </Empty>
    );
}
