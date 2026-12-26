import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Moves the focus to the title of a new page, as a browser does for a page that it loads. Without
 * this, a screen reader stays silent and Tab goes on from the link of the old page.
 */
export function useFocusOnPageChange(page: string): RefObject<HTMLElement | null> {
    const main = useRef<HTMLElement>(null);
    const shownPage = useRef(page);
    useEffect(() => {
        if (shownPage.current !== page) {
            shownPage.current = page;
            main.current?.querySelector("h1")?.focus();
        }
    }, [page]);
    return main;
}

export function useDocumentTitle(title: string): void {
    useEffect(() => {
        document.title = title;
    }, [title]);
}
