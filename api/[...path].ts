import type { IncomingMessage, ServerResponse } from 'http';
import { createOrbitApp } from '../server.ts';

// Vercel treats api/index.ts as the /api endpoint only. This catch-all
// forwards nested endpoints such as /api/admin/session to the shared Express
// router instead of allowing Vercel to return its own 404 page.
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
