import { Module, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { verifyInternal, type AdminConfig, type AdminRequest } from '../admin/admin-auth.js';
import type { Database } from '../../database.js';
import { createCatalogReferencesControllers } from './catalog-references.controller.js';

export function createCatalogReferencesModule(database: Database, config: AdminConfig) {
  class RefsGuard implements CanActivate {
    async canActivate(context: ExecutionContext) {
      await verifyInternal(context.switchToHttp().getRequest<AdminRequest>(), config, ['refs.read']);
      return true;
    }
  }

  const { ReferenceController } = createCatalogReferencesControllers(database, RefsGuard);

  @Module({ controllers: [ReferenceController], providers: [RefsGuard] })
  class CatalogReferencesModule {}

  return CatalogReferencesModule;
}
