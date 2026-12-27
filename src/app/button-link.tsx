import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ButtonLinkProps = ComponentProps<"a"> & VariantProps<typeof buttonVariants>;

/** `Button` gives a link the role of a button, so screen readers wouldn't list it as a link. */
export function ButtonLink({ variant, size, className, children, ...props }: ButtonLinkProps) {
    return (
        <a
            className={cn(
                buttonVariants({ variant, size }),
                "pointer-coarse:min-h-touch",
                className,
            )}
            {...props}
        >
            {children}
        </a>
    );
}
