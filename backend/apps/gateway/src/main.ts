import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from '@smartgym/common';
import { appModule } from './app.module.js';
import { loadConfig, loadTls } from './config.js';
import { UpstreamProxy } from './proxy.js';
import { PoseSockets } from './routing/pose-socket.js';

// A process in an unknown state must not keep serving traffic: log, then exit so the
// container restart policy brings up a clean instance.
const fatal = (kind: string) => (error: unknown) => {
  const detail = error instanceof Error ? error.name + ' ' + ((error as NodeJS.ErrnoException).code ?? '') + '\n' + (error.stack ?? '').split('\n').slice(1, 7).join('\n') : 'unknown error';
  process.stderr.write(kind + ' ' + detail + '\n');
  process.exit(1);
};
process.on('uncaughtException', fatal('[UNCAUGHT EXCEPTION]'));
process.on('unhandledRejection', fatal('[UNHANDLED REJECTION]'));

async function main(): Promise<void> {
  const config = loadConfig();
  const tls = await loadTls(config);
  const sockets = new PoseSockets(process.env.BFF_WEB_ORIGIN);
  const app = await NestFactory.create<NestExpressApplication>(appModule(config, tls), {
    bodyParser: false,
    bufferLogs: true,
    httpsOptions: tls.server, // Node's default minimum is TLS 1.2
  });
  app.useLogger(app.get(Logger));
  app.disable('x-powered-by');
  const server = app.getHttpServer();
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  const stopSockets = sockets.attach(server, app.get(UpstreamProxy).upgrade);
  app.enableShutdownHooks();
  await app.listen(config.GATEWAY_PORT, config.GATEWAY_HOST);
  app.get(Logger).log('SmartGym Gateway ready');
  const stop = () => { stopSockets(); void app.close(); setTimeout(() => process.exit(0), 10000).unref(); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

main().catch(error => {
  console.error('Gateway startup failed; verify configuration and TLS files', error instanceof Error ? error.name : 'unknown error');
  process.exitCode = 1;
});
