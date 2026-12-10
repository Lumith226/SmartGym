import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardMemberAccess, isPublicEntry } from '../../backend/apps/gateway/dist/auth/page-access.js';
import { AuthError } from '../../backend/apps/gateway/dist/auth/http.js';
import { safeReturnPath } from '../../frontend/app/auth/navigation.ts';
import { fieldError } from '../../frontend/app/auth/validation.ts';
import { findRoute } from '../../backend/apps/gateway/dist/routing/routes.js';

test('workout session lifecycle routes require the Workout user scope', () => {
  for (const [path, method] of [['/api/v1/workout-sessions', 'POST'], ['/api/v1/workout-sessions/00000000-0000-4000-8000-000000000001', 'PATCH']]) {
    const route = findRoute(path, method);
    assert.equal(route?.upstream, 'workout');
    assert.equal(route?.access, 'user');
    assert.equal(route?.audience, 'workout');
    assert.equal(route?.sameOrigin, true);
  }
});

function response() {
  return { status: 0, headers: {}, body: '', setHeader(name, value) { this.headers[name] = value; },
    getHeader(name) { return this.headers[name]; }, writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
    end(body = '') { this.body = body; } };
}

test('landing and account recovery stay public; feature pages and data do not', () => {
  for (const path of ['/', '/dang-nhap', '/dang-ky', '/xac-minh-email', '/quen-mat-khau', '/dat-lai-mat-khau', '/_next/static/chunks/app.js', '/api/v1/media/repdb_abc123/1']) assert.equal(isPublicEntry(path), true, path);
  for (const path of ['/bai-tap', '/bai-tap/push-up', '/ke-hoach-tap', '/cong-cu', '/ban-do-co-the', '/app', '/admin', '/sitemap.xml', '/_next/image', '/api/v1/exercises', '/dang-nhap/private', '/api/v1/media/repdb_abc123', '/api/v1/media/Bad/1/extra']) assert.equal(isPublicEntry(path), false, path);
});

test('guest HTML and RSC requests preserve the requested destination and query', async () => {
  for (const headers of [{}, { rsc: '1' }]) {
    const res = response(), url = '/app/tap-ai?exercise=push_up';
    assert.equal(await guardMemberAccess({ url, headers }, res, '/app/tap-ai'), true);
    assert.equal(res.status, 303);
    assert.equal(new URL(res.headers.Location, 'https://test.invalid').searchParams.get('next'), url);
    assert.equal(res.headers['cache-control'], 'no-store');
  }
});

test('guest API requests are denied; forged cookies and unavailable identity fail closed', async () => {
  const guest = response();
  await guardMemberAccess({ url: '/api/v1/exercises', headers: {} }, guest, '/api/v1/exercises');
  assert.equal(guest.status, 401);
  for (const status of [401, 503]) {
    const res = response();
    await guardMemberAccess({ url: '/bai-tap', headers: { cookie: 'forged=1' } }, res, '/bai-tap', async () => { throw new AuthError(status); });
    assert.equal(res.status, status === 401 ? 303 : 503);
  }
});

test('a verified session can proceed with private cache policy', async () => {
  const res = response();
  assert.equal(await guardMemberAccess({ url: '/bai-tap', headers: { cookie: 'session=test' } }, res, '/bai-tap', async () => ({ userId: 'test' })), false);
  assert.equal(res.headers['cache-control'], 'private, no-store');
});

test('return paths retain library filters and exercise context, reject external destinations', () => {
  for (const path of ['/bai-tap?q=chong+day', '/bai-tap/push-up', '/ke-hoach-tap?add=repdb_push_up', '/app/tap-ai?exercise=push_up']) assert.equal(safeReturnPath(path), path);
  for (const path of ['https://evil.test', '//evil.test', '/\\evil.test', '/%2f%2fevil.test', '/app/../../dang-nhap', '/api/v1/me', '/app\r\nLocation:evil']) assert.equal(safeReturnPath(path), '/app', path);
});

test('required, email and password errors identify the field in Vietnamese', () => {
  assert.equal(fieldError({ name: 'displayName', label: 'Họ và tên' }, '  '), 'Vui lòng nhập họ và tên.');
  assert.match(fieldError({ name: 'email', label: 'Email', type: 'email' }, 'email-sai'), /Email chưa đúng định dạng/);
  const password = { name: 'password', label: 'Mật khẩu', type: 'password', minLength: 8 };
  assert.equal(fieldError(password, '123'), 'Mật khẩu phải có ít nhất 8 ký tự.');
  assert.equal(fieldError(password, 'Valid123!'), '');
});
