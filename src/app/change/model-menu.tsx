import { ChevronDownIcon } from "lucide-react";
import { EFFORTS, MODELS } from "@/change-types";
import type { ChangeRequest } from "@/change-types";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Choice = Pick<ChangeRequest, "model" | "effort">;

interface ModelMenuProps extends Choice {
    onChange: (choice: Partial<Choice>) => void;
}

/** Which model makes the change, and how much it thinks. Counts from the next request on. */
export function ModelMenu({ model, effort, onChange }: ModelMenuProps) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
                <span className="sr-only">Model:</span>
                {MODELS[model]}
                <span className="font-normal text-muted-foreground">{EFFORTS[effort]}</span>
                <ChevronDownIcon data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="w-44">
                <Options
                    label="Model"
                    names={MODELS}
                    value={model}
                    onChange={(value) => onChange({ model: value })}
                />
                <DropdownMenuSeparator />
                <Options
                    label="Effort"
                    names={EFFORTS}
                    value={effort}
                    onChange={(value) => onChange({ effort: value })}
                />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

interface OptionsProps<T extends string> {
    label: string;
    names: Record<T, string>;
    value: T;
    onChange: (value: T) => void;
}

function Options<T extends string>({ label, names, value, onChange }: OptionsProps<T>) {
    return (
        <DropdownMenuGroup>
            <DropdownMenuLabel>{label}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
                {Object.entries<string>(names).map(([option, name]) => (
                    <DropdownMenuRadioItem key={option} value={option}>
                        {name}
                    </DropdownMenuRadioItem>
                ))}
            </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
    );
}
