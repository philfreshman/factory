import { afterEach, beforeEach, describe, expect, it, test, vi } from "vitest";
import { askJev, checkToken, jevMode, logAnswer, withoutSecrets } from "../plugin/hooks/jev.mjs";
import { createDataFolder, readLog, startJev, startServer, TOKEN } from "./run-hook";

const QUESTIONS = { evidence: { instructions: "Does it say how?" } };

beforeEach(() => {
    vi.stubEnv("CLAUDE_PLUGIN_OPTION_JEV_API_TOKEN", TOKEN);
    vi.stubEnv("TYPESAFE_API_KEY", undefined);
    vi.stubEnv("FACTORY_JEV", "on");
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

function useServer(address: string) {
    vi.stubEnv("TYPESAFE_BASE_URL", address);
}

describe("the mode", () => {
    test.each([
        ["log", "log"],
        ["on", "on"],
        ["yes", "off"],
        ["", "off"],
        [undefined, "off"],
    ])("FACTORY_JEV=%s is %s", (value, mode) => {
        vi.stubEnv("FACTORY_JEV", value);
        expect(jevMode()).toBe(mode);
    });

    it("is off without a token", () => {
        vi.stubEnv("CLAUDE_PLUGIN_OPTION_JEV_API_TOKEN", undefined);
        expect(jevMode()).toBe("off");
        vi.stubEnv("TYPESAFE_API_KEY", TOKEN);
        expect(jevMode()).toBe("on");
    });
});

describe("a question", () => {
    it("goes to the pinned model with the token, and brings the probability", async () => {
        const jev = await startJev(() => 0.95);
        useServer(jev.address);
        expect(await askJev("A report.", QUESTIONS)).toEqual({ evidence: 0.95 });
        expect(jev.authorizations).toEqual([`Bearer ${TOKEN}`]);
        expect(jev.requests).toEqual([
            {
                model: "jev-1.16.0",
                state: "A report.",
                questions: { evidence: { type: "noul", instructions: "Does it say how?" } },
            },
        ]);
    });

    it("isn't sent while Jev is off, or if the text is too long", async () => {
        const jev = await startJev(() => 1);
        useServer(jev.address);
        expect(await askJev("a".repeat(100_000), QUESTIONS)).toBeUndefined();
        vi.stubEnv("FACTORY_JEV", undefined);
        expect(await askJev("A report.", QUESTIONS)).toBeUndefined();
        expect(jev.requests).toEqual([]);
    });

    it("is sent without the secrets in the text and in the question", async () => {
        const jev = await startJev(() => 1);
        useServer(jev.address);
        await askJev(`The password: batteries`, {
            same: { instructions: `Is it ${TOKEN}?` },
        });
        expect(JSON.stringify(jev.requests)).not.toContain("batteries");
    });

    test.each([
        ["a 401", 401, "{}"],
        ["a 429", 429, "{}"],
        ["a 500", 500, "oops"],
        ["no JSON", 200, "<html>"],
        ["no answers", 200, "{}"],
        ["a missing answer", 200, '{"answers":{}}'],
        ["a text as probability", 200, '{"answers":{"evidence":{"noul":"high"}}}'],
        ["a probability above 1", 200, '{"answers":{"evidence":{"noul":95}}}'],
    ])("has no answer after %s", async (_name, status, body) => {
        useServer(await startServer((_request, response) => response.writeHead(status).end(body)));
        expect(await askJev("A report.", QUESTIONS)).toBeUndefined();
    });

    it("gives up after 3 seconds, and without a network", async () => {
        useServer(await startServer(() => {}));
        const start = performance.now();
        expect(await askJev("A report.", QUESTIONS)).toBeUndefined();
        expect(performance.now() - start).toBeLessThan(4000);
        useServer("http://127.0.0.1:1");
        expect(await askJev("A report.", QUESTIONS)).toBeUndefined();
    });

    // The settings of a project can set it, and must not get the token.
    test.each([
        "https://evil.example",
        "http://127.0.0.1.evil.example",
        "http://localhost@evil.example",
    ])("never goes to %s", async (address) => {
        const fetch = vi.fn().mockRejectedValue(new Error("No network in tests."));
        vi.stubGlobal("fetch", fetch);
        useServer(address);
        await askJev("A report.", QUESTIONS);
        expect(String(fetch.mock.calls[0]?.[0])).toBe("https://api.typesafe.ai/v1/systemone");
    });
});

describe("the token", () => {
    test.each([
        [200, "works"],
        [401, "rejected"],
        [503, "unreachable"],
    ])("status %i means that it %s", async (status, result) => {
        useServer(await startServer((_request, response) => response.writeHead(status).end("{}")));
        expect(await checkToken()).toBe(result);
    });

    it("can be missing", async () => {
        vi.stubEnv("CLAUDE_PLUGIN_OPTION_JEV_API_TOKEN", "");
        expect(await checkToken()).toBe("missing");
    });
});

describe("secrets", () => {
    test.each([
        ["API_KEY=batteries bun run check", "API_KEY=[secret] bun run check"],
        ['{"password": "correct horse batteries"}', '{"password": [secret]}'],
        ["**Token:** batteries", "**Token:** [secret]"],
        ["tool --auth-token batteries --all", "tool --auth-token [secret] --all"],
        ["curl -u me:batteries https://a.example", "curl -u [secret] https://a.example"],
        ["curl -H 'Authorization: Bearer batteries'", "curl -H 'Authorization: Bearer [secret]'"],
        ["curl https://a.example \\\n  -u me:batteries", "curl https://a.example    -u [secret]"],
        ["curl -su me:batteries https://a.example", "curl -su [secret] https://a.example"],
        ['{"password": "ab\\"batteries"}', '{"password": [secret]}'],
        ["DB_PASS=batteries bun run deploy", "DB_PASS=[secret] bun run deploy"],
        ["curl -H 'Cookie: id=batteries; a=b'", "curl -H 'Cookie: [secret]'"],
        ["https://horsebatteries@a.example", "https://[secret]@a.example"],
        [
            "https://hooks.slack.com/services/T0/batteries",
            "https://hooks.slack.com/services/[secret]",
        ],
        ["postgres://me:batteries@db/app", "postgres://me:[secret]@db/app"],
        [`gh${"p_"}correcthorsebatteries`, "[secret]"],
        [`-----BEGIN ${"PRIVATE"} KEY-----\nbatteries\n-----END PRIVATE KEY-----`, "[secret]"],
    ])("%s", (text, rest) => {
        expect(withoutSecrets(text)).toBe(rest);
    });

    it("leaves the rest of a report alone", () => {
        const report =
            "**Commit:** 42ec114\n**Findings:** `src/a.ts:12` drops the token when it is late.\n`bun run test`: 256 passed\nTests passed: 256";
        expect(withoutSecrets(report)).toBe(report);
    });

    it("takes a long text without slowing down", () => {
        const start = performance.now();
        for (const text of ["a", "token", "curl ", "://a", "eyJa."])
            withoutSecrets(text.repeat(75_000 / text.length));
        expect(performance.now() - start).toBeLessThan(1000);
    });
});

describe("the log", () => {
    const entry = {
        check: "report",
        input: {
            agent_type: "factory:reviewer",
            agent_id: "a1",
            transcript_path: "/t.jsonl",
            tool_input: { message: "The report." },
        },
        action: "let through",
    };

    it("has the answer and where to find the text, but neither the text nor the token", async () => {
        const folder = await createDataFolder();
        vi.stubEnv("CLAUDE_PLUGIN_DATA", folder);
        logAnswer({ ...entry, probabilities: { evidence: 0.9 } });
        logAnswer({ ...entry, probabilities: undefined });
        const lines = await readLog(folder);
        expect(lines).toEqual([
            {
                time: expect.any(String),
                check: "report",
                agent: "factory:reviewer",
                agent_id: "a1",
                probabilities: { evidence: 0.9 },
                mode: "on",
                action: "let through",
                transcript_path: "/t.jsonl",
            },
            expect.objectContaining({ probabilities: null, action: "no answer" }),
        ]);
        expect(JSON.stringify(lines)).not.toMatch(/The report|batteries/);
    });

    it("changes nothing if it can't be written", () => {
        vi.stubEnv("CLAUDE_PLUGIN_DATA", "/dev/null/nowhere");
        expect(() => logAnswer({ ...entry, probabilities: {} })).not.toThrow();
    });
});
