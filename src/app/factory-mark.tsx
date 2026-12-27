// The shape from .github/assets/icon.svg without its tile. It is drawn inline, because an image
// file can't take the text color of the theme.
const OUTLINE =
    "M2 2.4A0.4 0.4 0 0 1 2.4 2L9.6 2A0.4 0.4 0 0 1 10 2.4L10 9.26A0.4 0.4 0 0 0 10.61 9.59L15.39 6.57A0.4 0.4 0 0 1 16 6.91L16 9.26A0.4 0.4 0 0 0 16.61 9.59L21.39 6.57A0.4 0.4 0 0 1 22 6.91L22 21.6A0.4 0.4 0 0 1 21.6 22L2.4 22A0.4 0.4 0 0 1 2 21.6ZM4 4.4A0.4 0.4 0 0 1 4.4 4L7.6 4A0.4 0.4 0 0 1 8 4.4L8 12.89A0.4 0.4 0 0 0 8.61 13.23L13.39 10.21A0.4 0.4 0 0 1 14 10.54L14 12.89A0.4 0.4 0 0 0 14.61 13.23L19.39 10.21A0.4 0.4 0 0 1 20 10.54L20 19.6A0.4 0.4 0 0 1 19.6 20L4.4 20A0.4 0.4 0 0 1 4 19.6Z";

export function FactoryMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
            <path fill="currentColor" fillRule="evenodd" d={OUTLINE} />
            <path
                className="stroke-amber-500"
                fill="none"
                strokeWidth="2.4"
                strokeLinecap="round"
                d="M8 16h.01M12 16h.01M16 16h.01"
            />
        </svg>
    );
}
