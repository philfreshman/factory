import { BookOpenIcon, BotIcon, ScaleIcon, WebhookIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DefinitionKind } from "@/types";

interface KindText {
    icon: LucideIcon;
    one: string;
    many: string;
    about: string;
}

export const KINDS: Record<DefinitionKind, KindText> = {
    agent: {
        icon: BotIcon,
        one: "Agent",
        many: "Agents",
        about: "Workers with one job each. Each starts with an empty context and hands back a report.",
    },
    skill: {
        icon: BookOpenIcon,
        one: "Skill",
        many: "Skills",
        about: "Instructions that Claude loads when a task needs them, or when a person types their command.",
    },
    rule: {
        icon: ScaleIcon,
        one: "Rule",
        many: "Rules",
        about: "What Claude has to follow, always or only for the files that match.",
    },
    hook: {
        icon: WebhookIcon,
        one: "Hook",
        many: "Hooks",
        about: "Programs that Claude Code runs at a fixed moment, whatever the model decides.",
    },
};

export const KIND_ORDER: DefinitionKind[] = ["agent", "skill", "rule", "hook"];
