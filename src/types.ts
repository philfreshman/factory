// The factory as the app shows it. `model/` reads it from `plugin/`, and nothing in `src/` writes it.

export type StageKind = "start" | "work" | "group" | "end";

export type StageColor = "blue" | "orange" | "pink" | "purple" | "green" | "teal";

export interface Stage {
    id: string;
    name: string;
    kind: StageKind;
    summary: string;
    /** What is different here in a project that uses Jev. */
    jev?: string;
    /** The stage this one is nested in. */
    parent?: string;
    /** The definition that does the work: an agent or a skill. For a group, the one that runs it. */
    worker?: DefinitionId;
    color?: StageColor;
    inputs: string[];
    outputs: string[];
    /** Systems that a request comes from or that a result goes to, such as `github`. */
    integrations: string[];
}

export interface Transition {
    /** `<from>-><to>` */
    id: string;
    from: string;
    to: string;
    when: string;
    /** What a human decides before this transition is taken. */
    gate?: string;
    /** How often this transition may be taken in one run. */
    limit?: number;
}

export type DefinitionKind = "agent" | "skill" | "rule" | "hook";

/** `<kind>:<name>`, for example `agent:triage`. */
export type DefinitionId = `${DefinitionKind}:${string}`;

export type SettingValue = string | number | boolean | string[];

/** One agent, skill, rule or hook. */
export interface Definition {
    id: DefinitionId;
    kind: DefinitionKind;
    name: string;
    description: string;
    /** Path from the root of the repository, with `/`. */
    path: string;
    /** Markdown without the frontmatter, or the source code of a hook. */
    body: string;
    /** The frontmatter without name and description. For a hook: `event`, `matcher` and `command`. */
    settings: Record<string, SettingValue>;
}

export const BLUEPRINT_ID = "blueprint";

export type DependencyVia =
    /** A stage of the blueprint is done by this definition. */
    | "stage"
    /** The frontmatter names it. */
    | "setting"
    /** The text names its path or, for a skill, its command. */
    | "mention";

export interface Dependency {
    /** `from` needs `to`. */
    from: DefinitionId | typeof BLUEPRINT_ID;
    to: DefinitionId | typeof BLUEPRINT_ID;
    via: DependencyVia[];
}

export interface FactoryFile {
    /** Path from the root of the repository, with `/`. */
    path: string;
    content: string;
}

export interface Problem {
    path: string;
    message: string;
}

export interface Factory {
    name: string;
    description: string;
    /** What is different in a project that uses Jev. */
    jev?: string;
    blueprintPath: string;
    /** The skill that runs the blueprint. */
    coordinator?: DefinitionId;
    /** Flat, in the order of the file. A nested stage follows its parent. */
    stages: Stage[];
    transitions: Transition[];
    definitions: Definition[];
    dependencies: Dependency[];
    /** Every file of the factory, sorted by path. */
    files: FactoryFile[];
    /** What is broken: a reference to nothing, a file that can't be read. */
    problems: Problem[];
}

/** What is selected on the canvas of the blueprint. */
export type BlueprintSelection =
    { type: "stage"; id: string } | { type: "transition"; id: string } | null;
