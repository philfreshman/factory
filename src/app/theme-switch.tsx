import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { SwitchItem } from "@/app/switch-item";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { applyTheme, readTheme, rememberTheme, THEME_KEY, watchSystemTheme } from "@/lib/theme";
import type { Theme } from "@/lib/theme";

const CHOICES: { theme: Theme; label: string; icon: LucideIcon }[] = [
    { theme: "light", label: "Light", icon: SunIcon },
    { theme: "dark", label: "Dark", icon: MoonIcon },
    { theme: "system", label: "Same as the system", icon: MonitorIcon },
];

export function ThemeSwitch() {
    const [theme, setTheme] = useTheme();
    return (
        <ToggleGroup
            aria-label="Theme"
            size="sm"
            spacing={0.5}
            value={[theme]}
            onValueChange={([next]) => {
                // Pressing the active choice again would leave none.
                if (next) {
                    setTheme(next as Theme);
                }
            }}
        >
            {CHOICES.map(({ theme: value, label, icon: Icon }) => (
                <SwitchItem key={value} value={value} aria-label={label} title={label}>
                    <Icon />
                </SwitchItem>
            ))}
        </ToggleGroup>
    );
}

function useTheme(): [Theme, (theme: Theme) => void] {
    const [theme, setTheme] = useState(readTheme);
    useEffect(() => {
        applyTheme(theme);
        return watchSystemTheme(() => applyTheme(theme));
    }, [theme]);
    useEffect(() => {
        const followOtherTab = (event: StorageEvent) => {
            if (event.key === THEME_KEY) {
                setTheme(readTheme());
            }
        };
        window.addEventListener("storage", followOtherTab);
        return () => window.removeEventListener("storage", followOtherTab);
    }, []);
    const choose = (next: Theme) => {
        rememberTheme(next);
        setTheme(next);
    };
    return [theme, choose];
}
