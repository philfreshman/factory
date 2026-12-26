import type { Dependency, Factory, Stage, Transition } from "../types";
import type { Point, Rect } from "./canvas/geometry";

const EMPTY_FACTORY: Factory = {
    name: "made-up",
    description: "",
    blueprintPath: ".claude/factory.yaml",
    stages: [],
    transitions: [],
    definitions: [],
    dependencies: [],
    files: [],
    problems: [],
};

export function createFactory(parts: Partial<Factory>): Factory {
    return { ...EMPTY_FACTORY, ...parts };
}

export function createStage(id: string, parts: Partial<Stage> = {}): Stage {
    return { id, name: id, kind: "work", summary: "", ...emptyLists(), ...parts };
}

function emptyLists() {
    return { inputs: [], outputs: [], integrations: [] };
}

/** `a->b` as a transition from `a` to `b`. */
export function createTransition(id: string, parts: Partial<Transition> = {}): Transition {
    const [from = "", to = ""] = id.split("->");
    return { id, from, to, when: "", ...parts };
}

/** Rules with these names, where `a->b` means that `a` needs `b`. */
export function createDependencyFactory(names: string[], arrows: string[]): Factory {
    return createFactory({
        definitions: names.map((name) => ({
            id: `rule:${name}`,
            kind: "rule",
            name,
            description: "",
            path: `.claude/rules/${name}.md`,
            body: "",
            settings: {},
        })),
        dependencies: arrows.map((arrow): Dependency => {
            const [from, to] = arrow.split("->");
            return { from: `rule:${from}`, to: `rule:${to}`, via: ["mention"] };
        }),
    });
}

export function overlaps(a: Rect, b: Rect): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    );
}

/** The straight parts of a line, each as a box without a width or without a height. */
export function partsOf(points: Point[]): Rect[] {
    return points.slice(1).map((point, i) => {
        const previous = points[i] ?? point;
        return {
            x: Math.min(previous.x, point.x),
            y: Math.min(previous.y, point.y),
            width: Math.abs(previous.x - point.x),
            height: Math.abs(previous.y - point.y),
        };
    });
}

/** Also true when they only touch, or lie on each other. */
export function touches(a: Rect, b: Rect): boolean {
    return (
        a.x <= b.x + b.width &&
        b.x <= a.x + a.width &&
        a.y <= b.y + b.height &&
        b.y <= a.y + a.height
    );
}

export function pairsOf<T>(items: T[]): [T, T][] {
    return items.flatMap((a, i) => items.slice(i + 1).map((b): [T, T] => [a, b]));
}
