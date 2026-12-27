import { BLUEPRINT_ID, type Dependency, type Factory } from "../../types";
import type { Point, Rect } from "../canvas/geometry";
import { assignColumns, findReturnLines, type Line } from "./columns";
import { orderColumns } from "./order";
import {
    CARD_GAP,
    CARD_HEIGHT,
    CARD_WIDTH,
    COLUMN_GAP,
    HEADING_GAP,
    HEADING_HEIGHT,
    MIN_CARDS_PER_ROW,
    PASSAGE_HEIGHT,
    RETURN_LINE_OFFSET,
    SECTION_GAP,
} from "./sizes";

export interface PlacedDependency {
    dependency: Dependency;
    /** From what needs something to what it needs, with a point at each side of the columns between. */
    points: Point[];
}

export interface DependencyLayout {
    /** The cards of the definitions and of the blueprint, by id. */
    cards: Map<string, Rect>;
    dependencies: PlacedDependency[];
    /** Above the definitions that nothing is connected to. */
    aloneHeading?: Rect;
}

/** A dependency, drawn from left to right through a passage in each column between its two cards. */
interface Route {
    dependency: Dependency;
    /** It belongs to a cycle and leads back to the left. */
    isReturn: boolean;
    /** Ids of cards and passages, from left to right. */
    stops: string[];
}

export function layoutDependencies(factory: Factory): DependencyLayout {
    const ids = idsInOrder(factory);
    const dependencies = usableDependencies(ids, factory.dependencies);
    const connected = new Set<string>(dependencies.flatMap(({ from, to }) => [from, to]));
    const graph = layoutConnected(
        ids.filter((id) => connected.has(id)),
        dependencies,
    );
    const alone = layoutAlone(
        ids.filter((id) => !connected.has(id)),
        graph.columnCount,
        graph.height,
    );
    return {
        cards: new Map([...graph.cards, ...alone.cards]),
        dependencies: graph.dependencies,
        aloneHeading: alone.heading,
    };
}

/** What runs the factory comes first, so that a cycle starts with it. */
function idsInOrder({ coordinator, definitions }: Factory): string[] {
    const ids = definitions.map(({ id }) => id);
    const first = ids.filter((id) => id === coordinator);
    return [...first, BLUEPRINT_ID, ...ids.filter((id) => id !== coordinator)];
}

function usableDependencies(ids: string[], dependencies: Dependency[]): Dependency[] {
    const known = new Set(ids);
    return dependencies.filter(({ from, to }) => from !== to && known.has(from) && known.has(to));
}

function layoutConnected(ids: string[], dependencies: Dependency[]) {
    const returns = findReturnLines(ids, dependencies);
    const lines = dependencies.map((dependency) =>
        toRightward(dependency, returns.has(dependency)),
    );
    const columnOf = assignColumns(ids, lines);
    const routes = dependencies.map((dependency) =>
        planRoute(dependency, returns.has(dependency), columnOf),
    );
    const columns = orderColumns(fillColumns(columnOf, routes), routes.flatMap(linesOfRoute));
    const { slots, height } = placeColumns(columns, new Set(ids));
    return {
        cards: new Map(ids.flatMap((id) => entryOf(id, slots))),
        dependencies: routes.map((route) => placeRoute(route, slots)),
        columnCount: columns.length,
        height,
    };
}

function toRightward({ from, to }: Dependency, isReturn: boolean): Line {
    return isReturn ? { from: to, to: from } : { from, to };
}

function planRoute(
    dependency: Dependency,
    isReturn: boolean,
    columnOf: Map<string, number>,
): Route {
    const { from, to } = toRightward(dependency, isReturn);
    const first = columnOf.get(from) ?? 0;
    const passageCount = Math.max(0, (columnOf.get(to) ?? 0) - first - 1);
    const passages = Array.from({ length: passageCount }, (_, i) =>
        passageId(dependency, first + 1 + i),
    );
    return { dependency, isReturn, stops: [from, ...passages, to] };
}

function passageId({ from, to }: Dependency, column: number): string {
    return `${from}->${to}@${column}`;
}

function fillColumns(columnOf: Map<string, number>, routes: Route[]): string[][] {
    const columns: string[][] = [];
    const add = (id: string, column: number) => {
        columns[column] = [...(columns[column] ?? []), id];
    };
    const count = Math.max(-1, ...columnOf.values()) + 1;
    for (let column = 0; column < count; column += 1) columns[column] = [];
    for (const [id, column] of columnOf) add(id, column);
    for (const { stops } of routes) {
        const first = columnOf.get(stops[0] ?? "") ?? 0;
        stops.slice(1, -1).forEach((id, i) => add(id, first + 1 + i));
    }
    return columns;
}

function linesOfRoute({ stops }: Route): Line[] {
    return stops.slice(1).map((to, i) => ({ from: stops[i] ?? to, to }));
}

/** Cards and passages under each other, with the columns centered beside each other. */
function placeColumns(columns: string[][], cardIds: Set<string>) {
    const heightOf = (id: string) => (cardIds.has(id) ? CARD_HEIGHT : PASSAGE_HEIGHT);
    const columnHeights = columns.map(
        (ids) => ids.reduce((sum, id) => sum + heightOf(id) + CARD_GAP, 0) - CARD_GAP,
    );
    const height = Math.max(0, ...columnHeights);
    const slots = new Map<string, Rect>();
    columns.forEach((ids, column) => {
        let y = (height - (columnHeights[column] ?? 0)) / 2;
        for (const id of ids) {
            slots.set(id, { x: columnX(column), y, width: CARD_WIDTH, height: heightOf(id) });
            y += heightOf(id) + CARD_GAP;
        }
    });
    return { slots, height };
}

function columnX(column: number): number {
    return column * (CARD_WIDTH + COLUMN_GAP);
}

function placeRoute(
    { dependency, isReturn, stops }: Route,
    slots: Map<string, Rect>,
): PlacedDependency {
    const points = stops.flatMap((id, i) => {
        const slot = slots.get(id);
        if (!slot) return [];
        const y = slot.y + slot.height / 2 + (isReturn ? RETURN_LINE_OFFSET : 0);
        const left = { x: slot.x, y };
        const right = { x: slot.x + slot.width, y };
        if (i === 0) return [right];
        return i === stops.length - 1 ? [left] : [left, right];
    });
    return { dependency, points: isReturn ? points.toReversed() : points };
}

function entryOf(id: string, slots: Map<string, Rect>): [string, Rect][] {
    const slot = slots.get(id);
    return slot ? [[id, slot]] : [];
}

/** Rows below the graph, as wide as the graph. */
function layoutAlone(ids: string[], columnCount: number, graphHeight: number) {
    if (ids.length === 0) return { cards: new Map<string, Rect>(), heading: undefined };
    const perRow = Math.max(MIN_CARDS_PER_ROW, columnCount);
    const top = graphHeight === 0 ? 0 : graphHeight + SECTION_GAP;
    const heading = {
        x: 0,
        y: top,
        width: columnX(perRow) - COLUMN_GAP,
        height: HEADING_HEIGHT,
    };
    const firstRow = top + HEADING_HEIGHT + HEADING_GAP;
    const cards = ids.map((id, i): [string, Rect] => {
        const x = (i % perRow) * (CARD_WIDTH + CARD_GAP);
        const y = firstRow + Math.floor(i / perRow) * (CARD_HEIGHT + CARD_GAP);
        return [id, { x, y, width: CARD_WIDTH, height: CARD_HEIGHT }];
    });
    return { cards: new Map(cards), heading };
}
