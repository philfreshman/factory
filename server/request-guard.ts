import type { IncomingMessage } from "node:http";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1):\d+$/;

/**
 * Any website that is open in the browser can send requests to this computer, and one of them could
 * start Claude Code. Browsers always say where a `POST` comes from. The check of the host stops a
 * website that points its own name to this computer.
 */
export function isFromOwnPage({ method, headers }: Pick<IncomingMessage, "method" | "headers">) {
    const { host = "", origin } = headers;
    return method === "POST" && origin === `http://${host}` && LOCAL_HOST.test(host);
}
