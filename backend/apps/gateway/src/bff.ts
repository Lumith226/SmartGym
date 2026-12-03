import type { Server, IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';

export type UpgradeHandler = (req: IncomingMessage, socket: Duplex, head: Buffer) => void;

/** BFF routes hosted by the Gateway (plain Node handlers in ./bff, moved from Web in T65). */
export interface Bff {
  /** Resolves true when the BFF answered; false means proxy the request to Web. */
  http(req: IncomingMessage, res: ServerResponse): Promise<boolean>;
  /** Registers Pose upgrades on the server; other upgrades go to `fallback`. Returns a stop function. */
  attach(server: Server, fallback: UpgradeHandler): () => void;
}

export const BFF = Symbol('SMARTGYM_GATEWAY_BFF');

export async function loadBff(): Promise<Bff> {
  // The handlers are untyped ESM copied next to the compiled output (nest-cli assets).
  const module = await import(new URL('./bff/router.mjs', import.meta.url).href) as { createBff(): Promise<Bff> };
  return module.createBff();
}
