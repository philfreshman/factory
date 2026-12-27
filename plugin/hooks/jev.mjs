// The client for Jev by TypeSafe AI, a model that answers yes-or-no questions about a text with a
// probability. The hooks import it. Every failure means that the factory goes on as without Jev.

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

/** Pinned, because another version may answer with other probabilities. */
const MODEL = "jev-1.16.0";
const TYPESAFE_ADDRESS = "https://api.typesafe.ai";
/** Below the `timeout` in `hooks.json`, so that a slow answer never makes the hook fail. */
const TIMEOUT_MS = 3000;
/** A question with its text may have 32,000 tokens. Dense text needs one for about 2.5 characters. */
const LONGEST_TEXT = 75_000;
const LOG_FILE = "jev-log.jsonl";

const UNAUTHORIZED = 401;

/**
 * A question whose answer is the probability of yes.
 * @typedef {object} Question
 * @property {string} instructions
 * @property {{ true: string, false: string }} [criteria]
 */

/** @typedef {"off" | "log" | "on"} Mode */

/**
 * `log` only writes the answers down, and `on` also acts on them. The token belongs to the person, and
 * `FACTORY_JEV` is the permission of the project, so it takes both.
 * @returns {Mode}
 */
export function jevMode() {
    const mode = process.env.FACTORY_JEV;
    return findToken() && (mode === "log" || mode === "on") ? mode : "off";
}

function findToken() {
    const { CLAUDE_PLUGIN_OPTION_JEV_API_TOKEN, TYPESAFE_API_KEY } = process.env;
    return CLAUDE_PLUGIN_OPTION_JEV_API_TOKEN?.trim() || TYPESAFE_API_KEY?.trim();
}

/**
 * The probability of yes for each question, or undefined after any failure.
 * @param {string} state the text that the questions are about
 * @param {Record<string, Question>} questions
 * @returns {Promise<Record<string, number> | undefined>}
 */
export async function askJev(state, questions) {
    if (jevMode() === "off") return undefined;
    const texts = [state, ...Object.values(questions).map(({ instructions }) => instructions)];
    if (texts.some((text) => text.length > LONGEST_TEXT)) return undefined;
    try {
        const response = await request("/v1/systemone", {
            model: MODEL,
            state: withoutSecrets(state),
            questions: Object.fromEntries(
                Object.entries(questions).map(([id, { instructions, ...others }]) => [
                    id,
                    { type: "noul", instructions: withoutSecrets(instructions), ...others },
                ]),
            ),
        });
        return response.ok
            ? readProbabilities(await response.json(), Object.keys(questions))
            : undefined;
    } catch {
        return undefined;
    }
}

/**
 * Whether TypeSafe accepts the token. Sends nothing about the project.
 * @returns {Promise<"missing" | "works" | "rejected" | "unreachable">}
 */
export async function checkToken() {
    if (!findToken()) return "missing";
    try {
        const { ok, status } = await request("/v1/models");
        if (status === UNAUTHORIZED) return "rejected";
        return ok ? "works" : "unreachable";
    } catch {
        return "unreachable";
    }
}

/**
 * @param {string} path
 * @param {unknown} [body]
 */
function request(path, body) {
    return fetch(new URL(path, findAddress()), {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${findToken()}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
}

/**
 * The tests put a server on this computer in the place of TypeSafe. No other address is taken, because
 * the settings of a project can set this variable, and would get the token of whoever opens it.
 */
function findAddress() {
    const address = process.env.TYPESAFE_BASE_URL;
    return address && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(address)
        ? address
        : TYPESAFE_ADDRESS;
}

/**
 * @param {any} response
 * @param {string[]} ids
 */
function readProbabilities(response, ids) {
    const answers = ids.map((id) => [id, response.answers[id].noul]);
    const areValid = answers.every(
        ([, value]) => typeof value === "number" && value >= 0 && value <= 1,
    );
    return areValid ? Object.fromEntries(answers) : undefined;
}

const SECRET = "[secret]";
const SECRET_NAME =
    // `DB_PASS`, but not the "passed" of a report.
    "(?:passw(?:or)?d|passphrase|[_-]pass(?![a-z])|secret|token|credentials?|(?:api|access|private|auth)[_-]?key)";
/** In double quotes, `\"` doesn't end the text. */
const QUOTED = `"(?:\\\\.|[^"\\\\])*"|'[^']*'`;
/** Each keeps what stands in front of the secret, as `$1`. */
const SECRETS = [
    /()-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/gs,
    // Tokens that say what they are: GitHub, GitLab, Slack, npm, PyPI, Hugging Face, AWS, Google, `sk-…`, JWT.
    /()\b(?:gh[a-z]_|github_pat_|glpat-|xox[a-z]-|npm_|pypi-|hf_|[sr]k[-_])[\w-]{12,}/g,
    /()\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
    /()\bAIza[\w-]{30,}/g,
    /()\beyJ[\w-]+\.[\w-]+\.[\w-]*/g,
    /(\bauthorization["']?\s*[:=]\s*["']?(?:\w+ +)?)[^\s"']+/gi,
    /(\bbearer +)[\w.~+/=-]{8,}/gi,
    // `https://user:password@host`
    /(:\/\/[^\s/:@]{0,100}:)[^\s/@]+(?=@)/g,
    // `https://token@host`. A short name, such as `git`, is no secret.
    /(:\/\/)[^\s/:@]{12,}(?=@)/g,
    /(\bcookie: *)[^\s"'=]+=[^\n"']+/gi,
    // The address of a webhook is all that it takes to use it.
    /(\b(?:hooks\.slack\.com\/\w+|discord(?:app)?\.com\/api\/webhooks)\/)[^\s"']+/g,
    // `API_KEY=…`, `"password": "…"`, `**Token:** …`, `--token …`
    new RegExp(
        `(${SECRET_NAME}[\\w-]{0,40}["'*_]*[ \\t]*[:=][*_ \\t]*)(?:${QUOTED}|[^\\s"',;&]+)`,
        "gi",
    ),
    new RegExp(`(--[\\w-]{0,40}${SECRET_NAME} +)(?:${QUOTED}|[^\\s"']+)`, "gi"),
    // `-u me:…`, also behind other short options, as in `-su me:…`.
    new RegExp(
        `(\\bcurl\\b[^\\n|;]{0,500}? (?:-[a-zA-Z]*u|--user)[ =]?)(?:${QUOTED}|[^\\s"']+)`,
        "g",
    ),
];

/**
 * Takes out what looks like a token, a key or a password. It knows the usual forms only.
 * @param {string} text
 */
export function withoutSecrets(text) {
    const token = findToken();
    // A command may go on in the next line, between an option and its secret.
    const joined = text.replaceAll("\\\n", " ");
    const withoutToken = token ? joined.replaceAll(token, SECRET) : joined;
    return SECRETS.reduce((rest, secret) => rest.replaceAll(secret, `$1${SECRET}`), withoutToken);
}

/**
 * Adds a line to the log, which is there to tune the thresholds. It holds no text that was judged:
 * the transcript has it.
 * @param {object} entry
 * @param {string} entry.check
 * @param {import("./io.mjs").HookInput} entry.input
 * @param {Record<string, number> | undefined} entry.probabilities undefined if no answer came
 * @param {string} entry.action what was done or, in the mode `log`, would have been done
 */
export function logAnswer({ check, input, probabilities, action }) {
    const folder = process.env.CLAUDE_PLUGIN_DATA;
    if (!folder) return;
    const line = {
        time: new Date().toISOString(),
        check,
        agent: input.agent_type ?? "main",
        agent_id: input.agent_id,
        probabilities: probabilities ?? null,
        mode: jevMode(),
        action: probabilities ? action : "no answer",
        transcript_path: input.transcript_path,
    };
    try {
        mkdirSync(folder, { recursive: true });
        appendFileSync(join(folder, LOG_FILE), `${JSON.stringify(line)}\n`);
    } catch {
        // A log that can't be written changes nothing for the run.
    }
}

/** Where the log is, for a text that a person reads. */
export function logPath() {
    return join(process.env.CLAUDE_PLUGIN_DATA ?? "", LOG_FILE);
}
