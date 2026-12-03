import 'reflect-metadata';
import { CanActivate, ExecutionContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger, withServiceLogging } from '@smartgym/common';
import type { Database } from './database.js';
import type { MediaStorage } from './modules/media/media-types.js';
import { ProblemFilter } from './catalog-problem-filter.js';
import { CatalogPublicModule } from './app.module.js';
import { authenticateUser, type AdminConfig, type AdminRequest } from './modules/admin/admin-auth.js';

export { ProblemFilter } from './catalog-problem-filter.js';

class CatalogUserGuard implements CanActivate {
  constructor(private readonly config: AdminConfig) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest & { path?: string }>();
    if (/^\/health\/(live|ready)$/.test(req.path ?? '')) return true;
    req.actor = await authenticateUser(req, this.config);
    return true;
  }
}

export async function createApp(database: Database, storage?: MediaStorage, authConfig?: AdminConfig) {
  const appModule = CatalogPublicModule.register(database, storage);

  const httpsOptions = authConfig
    ? { ...authConfig.tls, requestCert: true, rejectUnauthorized: true, minVersion: 'TLSv1.2' as const }
    : undefined;
  const root = withServiceLogging(appModule, 'catalog');
  const app = await NestFactory.create(root, httpsOptions ? { bufferLogs: true, httpsOptions } : { bufferLogs: true });
  app.useLogger(app.get(Logger));
  if (authConfig) app.useGlobalGuards(new CatalogUserGuard(authConfig));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
