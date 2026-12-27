import { useState } from "react";
import { readStored, store } from "@/lib/storage";

const JEV_KEY = "factory-jev";
const ON = "on";
const OFF = "off";

/** Whether the app shows the factory with Jev, as it was chosen last in this browser. */
export function useJev(): [boolean, (isOn: boolean) => void] {
    const [isOn, setIsOn] = useState(() => readStored(JEV_KEY) === ON);
    const choose = (next: boolean) => {
        store(JEV_KEY, next ? ON : OFF);
        setIsOn(next);
    };
    return [isOn, choose];
}
