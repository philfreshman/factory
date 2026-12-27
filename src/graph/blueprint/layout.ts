import type { Factory, Stage, Transition } from "../../types";
import { movePoint, moveRect, type Point, type Rect } from "../canvas/geometry";
import { runnerOf } from "./describe";
import type { ColumnCard, Link, Side } from "./link";
import { type Route, routeLinks } from "./routes";
import {
    CARD_HEIGHT,
    CARD_WIDTH,
    GROUP_BOTTOM_PADDING,
    GROUP_FOOTER_HEIGHT,
    GROUP_HEADER_HEIGHT,
    GROUP_SIDE_PADDING,
    INTEGRATION_ICON_GAP,
    INTEGRATION_ICON_SIZE,
    INTEGRATION_LINE_LENGTH,
    ROW_GAP,
} from "./sizes";

export interface PlacedStage {
    stage: Stage;
    rect: Rect;
    /** How many groups the stage is in. */
    depth: number;
}

export interface PlacedTransition extends Route {
    depth: number;
}

/** The icons beside a stage and the dotted line to it, as one box that touches the stage. */
export interface PlacedIntegrations {
    stage: Stage;
    rect: Rect;
    depth: number;
}

export interface BlueprintLayout {
    stages: PlacedStage[];
    transitions: PlacedTransition[];
    integrations: PlacedIntegrations[];
}

/** The layout of the stages with the same parent. The middle of the cards is at x = 0. */
interface Column extends BlueprintLayout {
    width: number;
    height: number;
}

interface Card extends ColumnCard {
    stage: Stage;
    nested?: Column;
}

/**
 * Stages from top to bottom, with nested ones inside their group. A transition that leaves its group
 * is drawn from the group, because a line through the border of a group would cross other cards.
 */
export function layoutBlueprint(factory: Factory): BlueprintLayout {
    const { stages, transitions, integrations } = layoutColumn(factory, undefined, 0);
    return { stages, transitions, integrations };
}

function layoutColumn(factory: Factory, parent: string | undefined, depth: number): Column {
    const cards = stackCards(factory, parent, depth);
    // The icons of integrations are at the left, where a lane would cross their dotted line.
    const hasIntegrations = cards.some((card) => card.stage.integrations.length > 0);
    const sides: Side[] = hasIntegrations ? ["right"] : ["right", "left"];
    const { routes, gutters } = routeLinks(cards, linksBetween(cards, factory), sides);
    const integrations = cards.flatMap((card) => placeIntegrations(card, depth));

    const cardsWidth = Math.max(CARD_WIDTH, ...cards.map((card) => card.width));
    const integrationsWidth = Math.max(0, ...integrations.map(({ rect }) => rect.width));
    // The same at both sides, so that the arrows between a group and its neighbors stay straight.
    const gutter = Math.max(gutters.left, gutters.right, integrationsWidth);

    return {
        stages: cards.flatMap((card) => placeCard(card, depth)),
        transitions: [
            ...routes.map((route) => ({ ...route, depth })),
            ...cards.flatMap((card) => card.nested?.transitions ?? []),
        ],
        integrations: [
            ...integrations,
            ...cards.flatMap((card) => card.nested?.integrations ?? []),
        ],
        width: cardsWidth + gutter * 2,
        height: bottomOf(cards.at(-1)),
    };
}

function stackCards(factory: Factory, parent: string | undefined, depth: number): Card[] {
    const cards: Card[] = [];
    for (const stage of factory.stages.filter((candidate) => candidate.parent === parent)) {
        const previous = cards.at(-1);
        const top = previous ? bottomOf(previous) + ROW_GAP : 0;
        cards.push(createCard(factory, stage, cards.length, top, depth));
    }
    return cards;
}

function createCard(
    factory: Factory,
    stage: Stage,
    index: number,
    top: number,
    depth: number,
): Card {
    if (stage.kind !== "group") {
        return { stage, index, top, width: CARD_WIDTH, height: CARD_HEIGHT };
    }
    const nested = layoutColumn(factory, stage.id, depth + 1);
    const bottom = runnerOf(stage, factory) ? GROUP_FOOTER_HEIGHT : GROUP_BOTTOM_PADDING;
    return {
        stage,
        index,
        top,
        width: nested.width + GROUP_SIDE_PADDING * 2,
        height: GROUP_HEADER_HEIGHT + nested.height + bottom,
        nested: moveColumn(nested, { x: 0, y: top + GROUP_HEADER_HEIGHT }),
    };
}

function moveColumn(column: Column, by: Point): Column {
    return {
        ...column,
        stages: column.stages.map((placed) => ({ ...placed, rect: moveRect(placed.rect, by) })),
        transitions: column.transitions.map((placed) => ({
            ...placed,
            points: placed.points.map((point) => movePoint(point, by)),
            ...(placed.label && { label: moveRect(placed.label, by) }),
        })),
        integrations: column.integrations.map((placed) => ({
            ...placed,
            rect: moveRect(placed.rect, by),
        })),
    };
}

function bottomOf(card: ColumnCard | undefined): number {
    return card ? card.top + card.height : 0;
}

function placeCard({ stage, top, width, height, nested }: Card, depth: number): PlacedStage[] {
    const rect = { x: -width / 2, y: top, width, height };
    return [{ stage, rect, depth }, ...(nested?.stages ?? [])];
}

function placeIntegrations({ stage, top, width, height }: Card, depth: number) {
    const count = stage.integrations.length;
    if (count === 0) return [];
    const iconsWidth = count * INTEGRATION_ICON_SIZE + (count - 1) * INTEGRATION_ICON_GAP;
    const boxWidth = iconsWidth + INTEGRATION_LINE_LENGTH;
    const rect = {
        x: -width / 2 - boxWidth,
        y: top + (height - INTEGRATION_ICON_SIZE) / 2,
        width: boxWidth,
        height: INTEGRATION_ICON_SIZE,
    };
    return [{ stage, rect, depth }];
}

function linksBetween(cards: Card[], factory: Factory): Link[] {
    const cardOf = new Map(cards.map((card) => [card.stage.id, card]));
    return factory.transitions.flatMap((transition) => {
        const ends = endsInColumn(transition, cardOf, factory.stages);
        return ends ? [{ transition, ...ends }] : [];
    });
}

/** The cards of this column that hold the two stages, if this is the column that has to draw it. */
function endsInColumn(
    transition: Transition,
    cardOf: Map<string, Card>,
    stages: Stage[],
): { from: Card; to: Card } | undefined {
    const from = cardThatHolds(transition.from, cardOf, stages);
    const to = cardThatHolds(transition.to, cardOf, stages);
    if (!from || !to) return undefined;
    // Both in the same group: a column further in draws it.
    if (from === to && !leadsToItself(transition, from)) return undefined;
    return { from, to };
}

function leadsToItself({ from, to }: Transition, card: Card): boolean {
    return from === to && from === card.stage.id;
}

function cardThatHolds(
    stageId: string,
    cardOf: Map<string, Card>,
    stages: Stage[],
): Card | undefined {
    const card = cardOf.get(stageId);
    if (card) return card;
    const parent = stages.find((stage) => stage.id === stageId)?.parent;
    return parent === undefined ? undefined : cardThatHolds(parent, cardOf, stages);
}
