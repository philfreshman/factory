import type { IncomingMessage } from "node:http";
import type { Socket } from "node:net";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1):\d+$/;
/** An IPv4 address has `::ffff:` in front when the server listens on IPv6 too. */
const LOCAL_ADDRESS = /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/;

interface Sender extends Pick<IncomingMessage, "method" | "headers"> {
    socket: Pick<Socket, "remoteAddress">;
}

/**
 * Any website that is open in the browser can send requests to this computer, and one of them could
 * start Claude Code. Browsers always say where a `POST` comes from. The check of the host stops a
 * website that points its own name to this computer. Programs can claim any origin and host, so the
 * check of the address stops other computers when the server is started with `--host`.
 */
export function isFromOwnPage({ method, headers, socket }: Sender): boolean {
    const { host = "", origin } = headers;
    const isOwnOrigin = origin === `http://${host}` && LOCAL_HOST.test(host);
    return method === "POST" && isOwnOrigin && LOCAL_ADDRESS.test(socket.remoteAddress ?? "");
}
