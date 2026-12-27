import { expect, it, test } from "vitest";
import {
    createDataFolder,
    jevEnvironment,
    runHook,
    startJev,
    startServer,
    TOKEN,
} from "./run-hook";

const INIT = { command_name: "factory:init" };

it("says that there is no token", async () => {
    const answer = await runHook("jev-status", INIT);
    expect(answer).toEqual({
        hookEventName: "UserPromptExpansion",
        additionalContext: expect.stringMatching(/There is no token\. FACTORY_JEV isn't set\./),
    });
});

test.each([
    [200, "The token works"],
    [401, "TypeSafe rejects it"],
    [500, "can't be reached"],
])("says after a %i: %s", async (status, text) => {
    const address = await startServer((_request, response) => response.writeHead(status).end("{}"));
    const folder = await createDataFolder();
    const answer = await runHook("jev-status", INIT, jevEnvironment(address, folder, "log"));
    expect(answer?.additionalContext).toContain(text);
    expect(answer?.additionalContext).toContain("FACTORY_JEV is `log`");
    expect(answer?.additionalContext).toContain(`${folder}/jev-log.jsonl`);
    expect(answer?.additionalContext).not.toContain(TOKEN);
});

it("stays quiet for another command", async () => {
    const jev = await startJev(() => 1);
    const environment = jevEnvironment(jev.address, await createDataFolder());
    const answer = await runHook("jev-status", { command_name: "factory:deliver" }, environment);
    expect(answer).toBeUndefined();
    expect(jev.authorizations).toEqual([]);
});
