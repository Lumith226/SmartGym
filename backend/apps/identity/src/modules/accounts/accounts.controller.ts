import { Controller, Get, Post, Patch, Delete, Req, Res, Body, Param, Query, Inject, HttpCode } from '@nestjs/common';
import { TLSSocket } from 'node:tls';
import { isIP } from 'node:net';
import { Identity, denied } from './identity.service.js';
import { validate } from './validation.js';

interface Request { method: string; path: string; headers: Record<string, string | string[] | undefined>; socket: TLSSocket }

interface Response { setHeader(name: string, value: string): void }

const cookieName = '__Host-sg_session';

function cookie(request: Request): string | undefined {
  const header = request.headers.cookie;
  if (typeof header !== 'string') return;
  const values = header.split(';').map(part => part.trim()).filter(part => part.startsWith(cookieName + '='));
  if (values.length > 1) denied('UNAUTHENTICATED', 401);
  return values[0]?.slice(cookieName.length + 1);
}

const sessionCookie = (value: string, age: number) => `${cookieName}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;

@Controller()
export class IdentityController {
  constructor(@Inject('IDENTITY') private readonly identity: Identity) {}
  private async limitIp(request: Request, category: string) {
    const ip = request.headers['x-smartgym-client-ip'];
    if (typeof ip !== 'string' || !isIP(ip)) denied('BAD_REQUEST', 400);
    const normalized = isIP(ip) === 6 ? new URL('http://[' + ip + ']').hostname : ip;
    await this.identity.limit('ip:' + category, normalized, 100);
  }
  private async input(request: Request, schema: string, body: unknown, category: string) {
    await this.limitIp(request, category);
    const value = validate(schema, body);
    const emailLimit = ['login', 'google-login'].includes(category) ? 10 : 3;
    if (value.email) await this.identity.limit('email:' + category, value.email.toLowerCase(), emailLimit);
    return value;
  }
  @Post('api/v1/auth/register') @HttpCode(202)
  async register(@Req() req: Request, @Body() body: unknown) { await this.identity.register(await this.input(req, 'RegisterRequest', body, 'register')); }
  @Post('api/v1/auth/verification-requests') @HttpCode(202)
  async resend(@Req() req: Request, @Body() body: unknown) { const value = await this.input(req, 'EmailRequest', body, 'verify-request'); await this.identity.requestEmail(value.email, 'VERIFY_EMAIL'); }
  @Post('api/v1/auth/password-reset-requests') @HttpCode(202)
  async resetRequest(@Req() req: Request, @Body() body: unknown) { const value = await this.input(req, 'EmailRequest', body, 'reset-request'); await this.identity.requestEmail(value.email, 'RESET_PASSWORD'); }
  @Post('api/v1/auth/verify-email') @HttpCode(204)
  async verify(@Req() req: Request, @Body() body: unknown) { const value = await this.input(req, 'TokenRequest', body, 'verify'); await this.identity.consume(value.token, 'VERIFY_EMAIL'); }
  @Post('api/v1/auth/password-reset') @HttpCode(204)
  async reset(@Req() req: Request, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const value = await this.input(req, 'ResetPasswordRequest', body, 'reset'); await this.identity.consume(value.token, 'RESET_PASSWORD', value.newPassword);
    res.setHeader('Set-Cookie', sessionCookie('', 0));
  }
  @Post('api/v1/auth/login') @HttpCode(200)
  async login(@Req() req: Request, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const value = await this.input(req, 'LoginRequest', body, 'login'), result = await this.identity.login(value, cookie(req));
    res.setHeader('Set-Cookie', sessionCookie(result.handle, 604800)); return result.profile;
  }
  @Post('internal/v1/identity/google-login') @HttpCode(200)
  async googleLogin(@Req() req: Request, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const value = await this.input(req, 'GoogleLoginIdentity', body, 'google-login');
    const result = await this.identity.loginWithGoogle(value, cookie(req));
    res.setHeader('Set-Cookie', sessionCookie(result.handle, 604800));
    return result.profile;
  }
  @Post('api/v1/auth/logout') @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.limitIp(req, 'logout');
    await this.identity.logout(cookie(req)); res.setHeader('Set-Cookie', sessionCookie('', 0));
  }
  @Get('api/v1/me') me(@Req() req: Request) { return this.identity.getMe(cookie(req)); }
  @Patch('api/v1/me')
  async update(@Req() req: Request, @Body() body: unknown) {
    return this.identity.updateMe(cookie(req), await this.input(req, 'ProfileUpdate', body, 'profile'), this.ifMatch(req));
  }
  @Post('api/v1/me/password') @HttpCode(200)
  async changePassword(@Req() req: Request, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const value = await this.input(req, 'ChangePasswordRequest', body, 'change-password');
    const result = await this.identity.changePassword(cookie(req), value.currentPassword, value.newPassword);
    res.setHeader('Set-Cookie', sessionCookie(result.handle, 604800));
    return result.profile;
  }
  @Get('api/v1/admin/users')
  listUsers(@Req() req: Request, @Query() query: Record<string, string | undefined>) {
    return this.identity.listUsers(cookie(req), {
      q: query.q, role: query.role, status: query.status,
      includeDeleted: query.includeDeleted === 'true',
      sort: query.sort,
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
    });
  }
  @Post('api/v1/admin/users') @HttpCode(201)
  async createUser(@Req() req: Request, @Body() body: unknown) {
    const value = await this.input(req, 'AdminUserCreate', body, 'admin-user');
    return this.identity.createUserByAdmin(cookie(req), value);
  }
  @Patch('api/v1/admin/users/:id')
  async updateUser(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    this.uuid(id);
    const value = await this.input(req, 'ProfileUpdate', body, 'admin-user');
    return this.identity.updateUserByAdmin(cookie(req), id, value, this.ifMatch(req));
  }
  @Delete('api/v1/admin/users/:id')
  async deleteUser(@Req() req: Request, @Param('id') id: string) {
    this.uuid(id);
    await this.limitIp(req, 'admin-user');
    return this.identity.deleteUserByAdmin(cookie(req), id, this.ifMatch(req));
  }
  @Post('api/v1/admin/users/:id/restore') @HttpCode(200)
  async restoreUser(@Req() req: Request, @Param('id') id: string) {
    this.uuid(id);
    await this.limitIp(req, 'admin-user');
    return this.identity.restoreUserByAdmin(cookie(req), id, this.ifMatch(req));
  }
  @Patch('api/v1/admin/users/:id/status')
  async updateUserStatus(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    this.uuid(id);
    const value = await this.input(req, 'AdminUserStatusUpdate', body, 'admin-user');
    return this.identity.setUserStatus(cookie(req), id, value.status as 'ACTIVE' | 'DISABLED', this.ifMatch(req));
  }
  @Patch('api/v1/admin/users/:id/role')
  async updateUserRole(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    this.uuid(id);
    const value = await this.input(req, 'AdminUserRoleUpdate', body, 'admin-user');
    return this.identity.setUserRoleByAdmin(cookie(req), id, value.role as 'USER' | 'ADMIN', this.ifMatch(req));
  }
  @Get('api/v1/admin/stats')
  adminStats(@Req() req: Request) { return this.identity.adminStats(cookie(req)); }
  @Get('api/v1/admin/identity-audit')
  identityAudit(@Req() req: Request, @Query() query: Record<string, string | undefined>) {
    return this.identity.listIdentityAudit(cookie(req), {
      action: query.action,
      actorId: query.actorId,
      targetUserId: query.targetUserId,
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
    });
  }
  @Post('internal/v1/identity/sessions/introspect') @HttpCode(200)
  introspect(@Body() body: unknown) { return this.identity.introspect(validate('IdentityIntrospection', body).sessionHandle); }
  @Get('internal/v1/identity/jwks') jwks() { return this.identity.options.keys.jwks; }
  @Get('internal/v1/identity/email-deliveries/:deliveryRef')
  delivery(@Param('deliveryRef') id: string) { this.uuid(id); return this.identity.resolveDelivery(id); }
  @Get('internal/v1/identity/users/:userId/notification-contact')
  contact(@Param('userId') id: string) { this.uuid(id); return this.identity.contact(id); }
  private uuid(value: string) { if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)) denied('BAD_REQUEST', 400); }
  private ifMatch(request: Request): number | undefined {
    const raw = request.headers['if-match'];
    if (raw === undefined) return undefined;
    if (typeof raw !== 'string') denied('BAD_REQUEST', 400);
    const match = /^"?v?([1-9]\d*)"?$/.exec(raw.trim());
    if (!match) denied('BAD_REQUEST', 400);
    return Number(match[1]);
  }
}
