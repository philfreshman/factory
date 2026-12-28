// Draws the blueprint as an SVG with what became of each stage. The mod `show-progress` shows it in its
// panel. The app draws the same blueprint, and `graph-layout.mjs` holds the positions from there.

/** @typedef {import("../types/index.d.ts").Graph} Graph */
/** @typedef {import("../types/index.d.ts").Step} Step */
/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { width: number, height: number }} Rect */

/**
 * @typedef {object} StageText
 * @property {string} id
 * @property {string} name
 * @property {string} kind
 * @property {import("../types/index.d.ts").StageColor} [color]
 * @property {number} titleHeight The height of the part with the name, which is the top of a group.
 */
/** @typedef {Rect & StageText} GraphStage */

/**
 * @typedef {object} GraphLine
 * @property {string} id The id of the transition.
 * @property {string} path
 * @property {Point} start
 * @property {Point} tip
 * @property {number} angle Where the arrowhead points: degrees from the right, clockwise.
 * @property {Rect} [label]
 * @property {boolean} hasGate Whether a human decides before it is taken.
 * @property {number} [limit]
 */

/** @typedef {{ width: number, height: number, stages: GraphStage[], lines: GraphLine[] }} GraphLayout */

/** A part of the size of the app, because a panel is narrower than its canvas. */
const SCALE = 0.82;

// Claude Code gives the drawing the text color of its theme, which `currentColor` takes over. These
// colors can't follow the theme, so they are readable on a light and on a dark background.
const BLUE = "#3b82f6";
const GREEN = "#1f9d55";
const AMBER = "#d17a0b";
const GRAY = "#808080";
/** @type {Record<import("../types/index.d.ts").StageColor, string>} */
export const STAGE_COLORS = {
    blue: "#5b8def",
    orange: "#e08a3c",
    pink: "#e0609f",
    purple: "#9b7be8",
    green: "#3fae6a",
    teal: "#2fa5bd",
};

/**
 * @typedef {object} Look
 * @property {string} words
 * @property {string} color
 * @property {string} symbol Drawn around 0, 0 in white, on a disc in the color.
 * @property {boolean} [isCurrent] Whether the run is there, which has to stand out.
 */

/** @type {Record<Step["state"], Look>} */
const LOOKS = {
    running: { words: "running", color: BLUE, symbol: disc(4), isCurrent: true },
    waiting: {
        words: "waiting for you",
        color: AMBER,
        symbol: `${disc(3, -3.2)}${stroke("M -5.5 6 A 5.5 5 0 0 1 5.5 6")}`,
        isCurrent: true,
    },
    paused: {
        words: "paused",
        color: AMBER,
        symbol: stroke("M -2.8 -4.5 V 4.5 M 2.8 -4.5 V 4.5"),
        isCurrent: true,
    },
    finished: { words: "finished", color: GREEN, symbol: stroke("M -4.5 0.5 L -1.5 3.5 L 4.5 -3") },
    skipped: { words: "skipped", color: GRAY, symbol: stroke("M -4 0 H 4") },
    ahead: { words: "not reached", color: GRAY, symbol: "" },
};

// Icons from Lucide, which the app uses too, for a square of 24.
const BOX_ICON =
    "M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16ZM3.3 7l8.7 5 8.7-5M12 22V12";
const START_ICON =
    "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2zM12 8v6M9 11h6";
/** Not the check mark of the app, which would say that the end is reached. */
const END_ICON =
    "M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528";
const PERSON_ICON = "M17 8A5 5 0 1 1 7 8A5 5 0 1 1 17 8M20 21a8 8 0 0 0-16 0";
const ICON_BOX = 24;
const ICON_SIZE = 21;
const GATE_ICON_SIZE = 16;

const CARD_RADIUS = 12;
const PADDING = 12;
const NAME_SIZE = 18;
const NOTE_SIZE = 14;
const LABEL_SIZE = 14;
const BADGE_RADIUS = 11;
const GAP = 8;

const ARROWHEAD = "M 0 0 L -10 -5 L -10 5 Z";
const TAKEN_LINE = { width: 2.75, opacity: 0.85 };
const OTHER_LINE = { width: 1.5, opacity: 0.28 };

const STYLE =
    "<style>.pulse{animation:pulse 2s ease-in-out infinite}@keyframes pulse{50%{opacity:.15}}" +
    "@media (prefers-reduced-motion:reduce){.pulse{animation:none}}</style>";

/**
 * @param {GraphLayout} layout
 * @param {Graph} graph
 * @param {number} [issue] The number of the issue that the graph is about, if it isn't about the run.
 * @returns {{ source: string, alt: string }}
 */
export function drawGraph(layout, graph, issue) {
    const { width, height, stages, lines } = layout;
    const steps = new Map(graph.steps.map((step) => [step.id, step]));
    const isTaken = (/** @type {GraphLine} */ { id }) => Boolean(graph.taken[id]);
    // Several lines share a part of their way, where the taken one has to be on top.
    const sorted = [...lines.filter((line) => !isTaken(line)), ...lines.filter(isTaken)];
    const size = `width="${Math.round(width * SCALE)}" height="${Math.round(height * SCALE)}"`;
    const source = [
        `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${width} ${height}">`,
        STYLE,
        cutOutLabels(layout),
        ...stages.map((stage) => drawStage(stage, steps.get(stage.id), issue)),
        `<g mask="url(#labels)">${sorted.map((line) => drawLine(line, isTaken(line))).join("")}</g>`,
        ...lines.map((line) => drawLabel(line, graph.taken[line.id])),
        "</svg>",
    ].join("");
    return { source, alt: describe(graph, issue) };
}

/**
 * The background of the panel isn't known, so a label can't cover its line. The line has a gap instead.
 * @param {GraphLayout} layout
 */
function cutOutLabels({ width, height, lines }) {
    const labels = lines.flatMap(({ label }) => (label ? [drawPill(label, 'fill="black"')] : []));
    return `<mask id="labels" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="white"/>${labels.join("")}</mask>`;
}

/**
 * @param {GraphStage} stage
 * @param {Step | undefined} step
 * @param {number | undefined} issue
 */
function drawStage(stage, step, issue) {
    const isGroup = stage.kind === "group";
    const isReached = step !== undefined && step.state !== "ahead" && step.state !== "skipped";
    const name = isGroup && issue !== undefined ? `${stage.name} of #${issue}` : stage.name;
    const content = drawIcon(stage) + drawName(stage, name) + (step ? drawState(stage, step) : "");
    return `<g>${drawFrame(stage, step)}<g opacity="${isReached ? 1 : 0.5}">${content}</g></g>`;
}

/**
 * @param {GraphStage} stage
 * @param {Step | undefined} step
 */
function drawFrame(stage, step) {
    const { x, y, width, height, kind } = stage;
    const rect = `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${CARD_RADIUS}"`;
    const look = step && LOOKS[step.state];
    if (look?.isCurrent && kind === "group") {
        return `${rect} fill="${look.color}" fill-opacity="0.05" stroke="${look.color}" stroke-width="2"/>`;
    }
    if (look?.isCurrent) {
        const pulse = step?.state === "running" ? ' class="pulse"' : "";
        return `${rect} fill="${look.color}" fill-opacity="0.18"/>${rect} fill="none" stroke="${look.color}" stroke-width="3.5"/>${rect}${pulse} fill="none" stroke="${look.color}" stroke-width="8" stroke-opacity="0.35"/>`;
    }
    const isFinished = step?.state === "finished";
    const dashes = step?.state === "skipped" ? ' stroke-dasharray="5 5"' : "";
    return `${rect} fill="currentColor" fill-opacity="${isFinished ? 0.06 : 0.02}" stroke="currentColor" stroke-opacity="${isFinished ? 0.45 : 0.22}" stroke-width="1.5"${dashes}/>`;
}

/** @param {GraphStage} stage */
function drawIcon({ x, y, titleHeight, kind, color }) {
    const paths = { start: START_ICON, end: END_ICON }[kind] ?? BOX_ICON;
    const at = { x: x + PADDING, y: y + (titleHeight - ICON_SIZE) / 2 };
    return drawPath(paths, at, ICON_SIZE, color ? STAGE_COLORS[color] : "currentColor");
}

/**
 * @param {string} path
 * @param {Point} at
 * @param {number} size
 * @param {string} color
 */
function drawPath(path, { x, y }, size, color) {
    return `<path d="${path}" transform="translate(${x} ${y}) scale(${size / ICON_BOX})" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/**
 * @param {GraphStage} stage
 * @param {string} name
 */
function drawName({ x, y, titleHeight }, name) {
    const at = { x: x + PADDING + ICON_SIZE + GAP, y: y + titleHeight / 2 };
    return drawText(name, at, `font-size="${NAME_SIZE}" font-weight="600"`);
}

/**
 * How it stands at the right end, with the rounds and the time before it.
 * @param {GraphStage} stage
 * @param {Step} step
 */
function drawState({ x, y, width, titleHeight }, { state, rounds, time }) {
    const { color, symbol } = LOOKS[state];
    const center = { x: x + width - PADDING - BADGE_RADIUS, y: y + titleHeight / 2 };
    const badge =
        state === "ahead"
            ? `<circle r="${BADGE_RADIUS - 1}" fill="none" stroke="currentColor" stroke-width="1.5"/>`
            : `<circle r="${BADGE_RADIUS}" fill="${color}"/>${symbol}`;
    const note = [rounds > 1 && `${rounds}×`, time].filter(Boolean).join(" · ");
    const at = { x: center.x - BADGE_RADIUS - GAP, y: center.y };
    const text = drawText(note, at, `font-size="${NOTE_SIZE}" text-anchor="end" opacity="0.8"`);
    return `<g transform="translate(${center.x} ${center.y})">${badge}</g>${note && text}`;
}

/**
 * @param {string} text
 * @param {Point} at Its middle from top to bottom.
 * @param {string} attributes
 */
function drawText(text, { x, y }, attributes) {
    return `<text x="${x}" y="${y}" dominant-baseline="central" fill="currentColor" ${attributes}>${escape(text)}</text>`;
}

/**
 * @param {GraphLine} line
 * @param {boolean} isTaken
 */
function drawLine({ path, start, tip, angle }, isTaken) {
    const { width, opacity } = isTaken ? TAKEN_LINE : OTHER_LINE;
    return `<g opacity="${opacity}" fill="currentColor"><path d="${path}" fill="none" stroke="currentColor" stroke-width="${width}"/><circle cx="${start.x}" cy="${start.y}" r="${width}"/><path d="${ARROWHEAD}" transform="translate(${tip.x} ${tip.y}) rotate(${angle})"/></g>`;
}

/**
 * How often a line may be taken, or was taken once it was, and whether a human decides about it.
 * @param {GraphLine} line
 * @param {number} [taken]
 */
function drawLabel({ label, limit, hasGate }, taken = 0) {
    if (!label) return "";
    const pill = drawPill(label, 'fill="none" stroke="currentColor" stroke-opacity="0.35"');
    const middle = label.y + label.height / 2;
    const text = taken > 0 ? `${taken} of ${limit}` : `max ${limit}`;
    const weight = taken > 0 ? 700 : 500;
    const center = { x: label.x + label.width / 2, y: middle };
    const corner = { x: center.x - GATE_ICON_SIZE / 2, y: middle - GATE_ICON_SIZE / 2 };
    return [
        pill,
        hasGate ? drawPath(PERSON_ICON, corner, GATE_ICON_SIZE, AMBER) : "",
        limit === undefined
            ? ""
            : drawText(
                  text,
                  center,
                  `font-size="${LABEL_SIZE}" font-weight="${weight}" text-anchor="middle"`,
              ),
    ].join("");
}

/**
 * @param {Rect} rect
 * @param {string} attributes
 */
function drawPill({ x, y, width, height }, attributes) {
    return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" ${attributes}/>`;
}

/**
 * @param {number} radius
 * @param {number} [y]
 */
function disc(radius, y = 0) {
    return `<circle cy="${y}" r="${radius}" fill="white"/>`;
}

/** @param {string} path */
function stroke(path) {
    return `<path d="${path}" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/**
 * The graph in words, for a screen reader: where the run is, then the other stages by their state.
 * @param {Graph} graph
 * @param {number} [issue]
 */
function describe({ steps }, issue) {
    const title = issue === undefined ? "Stages of the run" : `Stages of #${issue}`;
    const parts = /** @type {Step["state"][]} */ (Object.keys(LOOKS)).flatMap((state) => {
        const names = steps.filter((step) => step.state === state).map(describeStep);
        return names.length > 0 ? [`${LOOKS[state].words}: ${names.join(", ")}`] : [];
    });
    return [title, ...parts].join(". ");
}

/** @param {Step} step */
function describeStep({ name, rounds, result, time }) {
    const details = [result, rounds > 1 && `${rounds} rounds`, time].filter(Boolean);
    return details.length > 0 ? `${name} (${details.join(", ")})` : name;
}

/** @param {string} text */
function escape(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
