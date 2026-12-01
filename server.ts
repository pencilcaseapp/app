import express from 'express';
import compression from 'compression';
import { createRequestHandler } from '@react-router/express';
import { internalIpV4 } from 'internal-ip';
import { getConfig } from '~/config';
import { migrateDatabase } from '~/db/migrate';
import { startJobs, stopJobs } from '~/jobs';
import { createServer } from 'node:http';

import 'dotenv/config';

const app = express();
const server = createServer(app);
const config = getConfig();

app.use(compression());
app.disable('x-powered-by');
// Exactly one proxy (the CDN) sits in front; trusting the whole
// X-Forwarded-For chain would let clients spoof their address.
app.set('trust proxy', 1);

let stopLiveServer = async () => {};

if (config.environment === 'prod') {
  const live = await import('~/live');

  live.createLiveServer(server);
  stopLiveServer = live.stopLiveServer;

  // No other site frames the app or learns a document's link from the
  // Referer, and browsers keep to HTTPS and to the content types we send.
  app.use((_request, response, next) => {
    response.set({
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    });
    next();
  });

  app.use(
    '/assets',
    express.static('build/client/assets', { immutable: true, maxAge: '1y' }),
  );
  app.use(express.static('build/client', { maxAge: '1h' }));
  app.use(
    createRequestHandler({
      build: await import('./build/server/index.js' as string),
    }),
  );
}
else {
  const viteDevServer = await import('vite').then(vite =>
    vite.createServer({
      // HMR shares the app's port, so it also reaches a phone on the LAN.
      // Vite's CORS is off: it would add its own header to every response,
      // doubling the one `/contact` sets for the website.
      server: { middlewareMode: true, hmr: { server }, cors: false },
    }));

  server.on('upgrade', async (request, socket, head) => {
    const protocol = request.headers['sec-websocket-protocol'];

    if (protocol === 'vite-hmr' || protocol === 'vite-ping') {
      return;
    }

    const { ws } = await viteDevServer.ssrLoadModule('./app/live/index.ts');
    ws.handleUpgrade(request, socket, head);
  });

  const { createJobsBoard, JOBS_BOARD_PATH } = await import('~/jobs/board');
  const jobsBoard = createJobsBoard();

  if (jobsBoard) {
    app.use(JOBS_BOARD_PATH, jobsBoard);
  }

  app.use(viteDevServer.middlewares);
  app.use(
    createRequestHandler({
      // @ts-expect-error virtual module
      build: () =>
        viteDevServer.ssrLoadModule(
          'virtual:react-router/server-build',
        ),
    }),
  );
}

async function startServer() {
  await migrateDatabase();
  await startJobs();

  const localIp = await internalIpV4();
  const host = localIp ?? config.server.host;

  server.listen(config.server.port, config.server.host, () => {
    console.log(`🚀 App listening on http://localhost:${config.server.port}`);
    console.log(`🛜 Address on your network http://${host}:${config.server.port}`);
  });
}

/**
 * An instance is stopped with `SIGTERM` on every deployment and scale down,
 * which is the only chance the live server gets to persist the documents it
 * still holds in memory.
 */
async function stopServer() {
  server.close();
  await Promise.all([stopLiveServer(), stopJobs()]);
  process.exit(0);
}

process.on('SIGTERM', stopServer);
process.on('SIGINT', stopServer);

startServer();
