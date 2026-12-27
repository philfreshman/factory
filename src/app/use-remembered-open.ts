import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { readStored, store } from "@/lib/storage";

const OPEN = "open";
const CLOSED = "closed";

/** Whether a part of the app is open, as it was when the page was last used in this browser. */
export function useRememberedOpen(
    key: string,
    isOpenAtFirst: boolean,
): [boolean, Dispatch<SetStateAction<boolean>>] {
    const [isOpen, setIsOpen] = useState(() => readOpen(key) ?? isOpenAtFirst);
    const lastOpen = useRef(isOpen);
    useEffect(() => {
        // Only a change is stored, because the first value may depend on the width of the window.
        if (lastOpen.current !== isOpen) {
            lastOpen.current = isOpen;
            store(key, isOpen ? OPEN : CLOSED);
        }
    }, [key, isOpen]);
    return [isOpen, setIsOpen];
}

function readOpen(key: string): boolean | null {
    const stored = readStored(key);
    return stored === OPEN || stored === CLOSED ? stored === OPEN : null;
}
