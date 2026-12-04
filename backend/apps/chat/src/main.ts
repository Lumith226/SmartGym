import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Injectable, Module, RequestMethod, type MiddlewareConsumer, type NestMiddleware, type NestModule } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { InternalAuthError, InternalSigner, InternalVerifier, USER_PURGE_SCOPE, rolesOf, userPurgeMiddleware, type CallerPolicy } from '@smartgym/common';

/**
 * Chat service (ADR 0031 §3, T82): owns the conversation lease, provider choice, approved RAG
 * sources, Pose result ownership checks and answer formatting. Only the Gateway may call it,
 * on behalf of a signed-in user (Internal JWT, ADR 0029).
 */
export const CHAT_CALLERS: CallerPolicy = { gateway: ['user', 'admin'], identity: [USER_PURGE_SCOPE] };

type Principal = { userId: string; roles: string[] };
type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;
type ChatModule = {
  createChatHandler(options: { authenticate: (req: IncomingMessage) => Promise<Principal>; poseToken: (principal: Principal, audience: string) => string }): Handler;
};
type AdminRag = { handleAdminRag(req: IncomingMessage, res: ServerResponse): Promise<void> };
type History = {
  connectChatDatabase(): { end(): Promise<void> };
  migrateChat(pool: unknown): Promise<void>;
  createConversationHandler(options: { pool: unknown; authenticate: (req: IncomingMessage) => Promise<Principal> }): {
    purge(): Promise<void>; purgeUser(userId: string): Promise<Record<string, number>>; matches(path: string): boolean; handle(req: IncomingMessage, res: ServerResponse, path: string): Promise<void>;
  };
};
type Support = { AuthError: new (status: number, code: string) => Error; problem(res: ServerResponse, status: number, code: string): void };

async function main(): Promise<void> {
  const required = (name: string) => { const value = process.env[name]; if (!value) throw new Error('Missing ' + name); return value; };
  const [key, cert, ca] = await Promise.all(['KEY', 'CERT', 'CA'].map(field => readFile(required('CHAT_TLS_' + field + '_FILE'), 'utf8')));
  const verifier = InternalVerifier.fromEnv('chat', CHAT_CALLERS);
  const signer = InternalSigner.fromEnv('chat');
  // The handler is plain ESM copied next to the compiled output (nest-cli assets).
  const support = await import(new URL('./support.mjs', import.meta.url).href) as Support;
  const chat = await import(new URL('./chat-handler.mjs', import.meta.url).href) as ChatModule;
  const admin = await import(new URL('./admin-rag.mjs', import.meta.url).href) as AdminRag;
  const authenticate = async (req: IncomingMessage): Promise<Principal> => {
    try {
      const caller = await verifier.verify(req.headers.authorization, ['user']);
      return { userId: caller.userId!, roles: rolesOf(caller) };
    } catch (error) {
      if (error instanceof InternalAuthError) throw new support.AuthError(error.status, error.status === 401 ? 'UNAUTHENTICATED' : error.code);
      throw error;
    }
  };
  // Chat history per account (ADR 0035): own database, migrated before listening, 90-day retention.
  const historyModule = await import(new URL('./conversations.mjs', import.meta.url).href) as History;
  const pool = historyModule.connectChatDatabase();
  await historyModule.migrateChat(pool);
  const history = historyModule.createConversationHandler({ pool, authenticate });
  const purge = () => history.purge().catch(() => console.warn('Chat history purge failed'));
  void purge();
  setInterval(purge, 6 * 3600_000).unref();
  const handle = chat.createChatHandler({
    authenticate,
    poseToken: (principal, audience) => signer.token(audience, { scope: ['user', 'results.read'], actor: principal.userId }),
  });

  // Account-deletion saga participant (T72): Identity removes this account's chat history.
  const purgeUser = userPurgeMiddleware('chat', verifier, userId => history.purgeUser(userId));

  @Injectable()
  class ChatMiddleware implements NestMiddleware {
    async use(req: IncomingMessage, res: ServerResponse): Promise<void> {
      const path = (req.url ?? '').split('?')[0];
      res.setHeader('cache-control', 'no-store');
      res.setHeader('x-content-type-options', 'nosniff');
      if (req.method === 'GET' && (path === '/health/live' || path === '/health/ready')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: path === '/health/live' ? 'live' : 'ready' }));
        return;
      }
      if (path.startsWith('/internal/v1/users/')) {
        purgeUser(req, res, () => support.problem(res, 404, 'NOT_FOUND'));
        return;
      }
      if (path.startsWith('/api/v1/admin/rag/')) {
        // Admin RAG governance (T83): only an admin session forwarded by the Gateway.
        try {
          const caller = await verifier.verify(req.headers.authorization, ['admin']);
          if (!rolesOf(caller).includes('ADMIN')) { support.problem(res, 403, 'ADMIN_REQUIRED'); return; }
        } catch (error) {
          if (error instanceof InternalAuthError) { support.problem(res, error.status, error.status === 401 ? 'UNAUTHENTICATED' : error.code); return; }
          throw error;
        }
        await admin.handleAdminRag(req, res);
        return;
      }
      if (path !== '/api/v1/chat' && !path.startsWith('/api/v1/chat/')) { support.problem(res, 404, 'NOT_FOUND'); return; }
      if (history.matches(path)) { await history.handle(req, res, path); return; }
      await handle(req, res);
    }
  }
  @Module({ providers: [ChatMiddleware] })
  class AppModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
      consumer.apply(ChatMiddleware).forRoutes({ path: '{*path}', method: RequestMethod.ALL });
    }
  }

  // Node's default minimum is TLS 1.2; client certificates are required on this listener.
  const httpsOptions = { key, cert, ca, requestCert: true, rejectUnauthorized: true };
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'] as ('error' | 'warn')[], bodyParser: false,
    httpsOptions,
  });
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3446), process.env.HOST ?? '127.0.0.1');
}

main().catch(error => {
  console.error('Chat startup failed; check TLS, internal keys and RAG configuration', error instanceof Error ? error.name : 'unknown error');
  process.exitCode = 1;
});
