// @vitest-environment node
import { expect, it } from "vitest";
import { isFromOwnPage } from "./request-guard.ts";

const HOST = "localhost:5173";

it.each([HOST, "127.0.0.1:4000"])("lets the page at %s in", (host) => {
    expect(isFromOwnPage({ method: "POST", headers: { host, origin: `http://${host}` } })).toBe(
        true,
    );
});

it.each([
    ["GET", "GET", HOST, `http://${HOST}`],
    ["OPTIONS", "OPTIONS", HOST, `http://${HOST}`],
    ["another website", "POST", HOST, "https://example.com"],
    ["another port of this computer", "POST", HOST, "http://localhost:3000"],
    ["a page without an address", "POST", HOST, "null"],
    ["a request without an origin", "POST", HOST, undefined],
    [
        "a website that points its name to this computer",
        "POST",
        "evil.test:5173",
        "http://evil.test:5173",
    ],
    [
        "a name that starts like this computer",
        "POST",
        "localhost:1.evil.test:80",
        "http://localhost:1.evil.test:80",
    ],
    ["an address in the network", "POST", "192.168.1.5:5173", "http://192.168.1.5:5173"],
    ["a request without a host", "POST", undefined, "http://"],
])("refuses %s", (_name, method, host, origin) => {
    expect(isFromOwnPage({ method, headers: { host, origin } })).toBe(false);
});
