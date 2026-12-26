import type { SettingValue } from "../src/types.ts";

export type Fields = Record<string, unknown>;

export function isFields(value: unknown): value is Fields {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Text for anything a person may have typed, so that a mistake is visible and not lost. */
export function toText(value: unknown): string {
    if (value === undefined || value === null) return "";
    if (typeof value !== "object") return String(value);
    try {
        return JSON.stringify(value);
    } catch {
        // YAML can write a value that contains itself.
        return "…";
    }
}

export function toOptionalText(value: unknown): string | undefined {
    return toText(value) || undefined;
}

export function toTextList(value: unknown): string[] {
    if (value === undefined || value === null) return [];
    return Array.isArray(value) ? value.map(toText) : [toText(value)];
}

export function toSetting(value: unknown): SettingValue {
    if (typeof value === "number" || typeof value === "boolean") return value;
    return isStringList(value) ? value : toText(value);
}

function isStringList(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
}
