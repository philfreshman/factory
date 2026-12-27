// Tells `/factory:init` whether there is a token for Jev and whether it works, because a skill can't see
// that. It never repeats the token.

import { fileURLToPath } from "node:url";
import { answer, readInput } from "./io.mjs";
import { checkToken, logPath } from "./jev.mjs";

const COMMAND = "factory:init";

const TOKEN_STATUS = {
    missing: "There is no token.",
    works: "The token works.",
    rejected: "There is a token, and TypeSafe rejects it.",
    unreachable:
        "There is a token, and TypeSafe can't be reached to check it. The factory goes on without Jev until it can.",
};

async function main() {
    const { command_name: command } = await readInput();
    if (command !== COMMAND) return;
    const permission = process.env.FACTORY_JEV;
    answer("UserPromptExpansion", {
        additionalContext: [
            `Status of Jev: ${TOKEN_STATUS[await checkToken()]}`,
            permission ? `FACTORY_JEV is \`${permission}\`.` : "FACTORY_JEV isn't set.",
            `The log is \`${logPath()}\`.`,
        ].join(" "),
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
