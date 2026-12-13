import type { IncomingMessage, ServerResponse } from 'http';
import { createOrbitApp } from '../server.ts';

let cachedHandlerPromise: Promise<(req: IncomingMessage, res: ServerResponse) => void> | null = null;

function getOrbitVercelHandler() {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = createOrbitApp({
      enableViteMiddleware: false,
      serveStatic: false,
    }).then(({ app }) => app as unknown as (req: IncomingMessage, res: ServerResponse) => void);
  }
  return cachedHandlerPromise!;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getOrbitVercelHandler();
  return app(req, res);
}
