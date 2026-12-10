import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { startPostgres, freePort } from '../helpers/postgres.mjs';
import { startProcess } from '../helpers/processes.mjs';
import { startAuthStack } from '../helpers/auth-stack.mjs';
import { connectDatabase } from '../../backend/apps/catalog/dist/database.js';
import { migrate } from '../../backend/apps/catalog/dist/migrate.js';
import { importSnapshot } from '../../backend/apps/catalog/dist/import.js';

const axeScript = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
test.use({ ignoreHTTPSErrors: true, trace: 'off' });
let postgres, backend, web, database, url;

// Catalog isolation intentionally disables Identity/AI. Signed-in map tests below use Gateway.
test.beforeAll(async () => {
  test.setTimeout(90000);
  postgres = await startPostgres();
  database = connectDatabase(postgres.connectionString);
  await migrate(database);
  await importSnapshot(database, JSON.parse(await readFile('backend/apps/catalog/data/smartgym-m2.json', 'utf8')), true);
  const catalogPort = await freePort();
  backend = startProcess(['dist/main.js'], 'backend/apps/catalog', { PORT: String(catalogPort), DATABASE_URL: postgres.connectionString });
  await backend.waitFor('http://127.0.0.1:' + catalogPort + '/health/ready');
  const port = await freePort();
  url = 'http://127.0.0.1:' + port;
  web = startProcess(['server.mjs'], 'frontend', { NODE_ENV: 'production', PORT: String(port), HOST: '127.0.0.1', BFF_AUTH_ENABLED: 'false', NEXT_TELEMETRY_DISABLED: '1', CATALOG_URL: 'http://127.0.0.1:' + catalogPort, WEB_PUBLIC_ORIGIN: 'https://smartgym.example.test' });
  await web.waitFor(url);
});
test.afterAll(async () => {
  test.setTimeout(90000);
  await web?.stop(); await backend?.stop(); await database?.close(); await postgres?.stop();
});

const cards = page => page.locator('article').filter({ has: page.locator('h3') });
async function openSquat(page) {
  await cards(page).filter({ hasText: 'Squat không tạ' }).getByRole('link', { name: 'Chi tiết', exact: true }).click();
  await expect(page).toHaveURL(/\/bai-tap\/squat-khong-ta$/);
}

test('filter, open real instructions and use keyboard navigation', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(url + '/bai-tap');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thư viện bài tập');
  await page.getByRole('searchbox', { name: 'Lọc tên bài tập' }).fill('khong ta');
  await page.getByRole('searchbox').press('Enter');
  await expect(page).toHaveURL(/q=khong\+ta/);
  await page.getByRole('button', { name: /^Nhóm cơ/ }).click();
  await page.getByRole('button', { name: /^Đùi trước/ }).click();
  await expect(page).toHaveURL(/muscleGroupId=quadriceps/);
  const detail = cards(page).filter({ hasText: 'Squat không tạ' }).getByRole('link', { name: 'Chi tiết', exact: true });
  await detail.focus(); await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/bai-tap\/squat-khong-ta$/);
  await expect(page.getByRole('heading', { name: 'Cách thực hiện' })).toBeVisible();
  await expect(page.getByText(/Giữ bàn chân tiếp xúc với sàn/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('mobile search reflows, empty results and missing detail are actionable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(url + '/bai-tap');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('searchbox').fill('bai-khong-ton-tai'); await page.getByRole('searchbox').press('Enter');
  await expect(page.getByText('Không có bài tập phù hợp', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Đặt lại bộ lọc', exact: true }).click();
  await expect(cards(page).first()).toBeVisible();
  await page.goto(url + '/bai-tap/missing');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy bài tập' })).toBeVisible();
  await page.getByRole('link', { name: 'Trở về thư viện' }).click();
  await expect(page).toHaveURL(url + '/bai-tap');
});

test('pagination exposes all source exercises without duplicates', async ({ page }) => {
  await page.goto(url + '/bai-tap');
  await expect(cards(page)).toHaveCount(24);
  const first = await cards(page).locator('h3').allTextContents();
  await page.getByRole('button', { name: 'Sau →', exact: true }).click();
  await expect(page).toHaveURL(/page=2/); await expect(cards(page)).toHaveCount(11);
  const second = await cards(page).locator('h3').allTextContents();
  expect(new Set([...first, ...second]).size).toBe(35);
  await page.getByRole('button', { name: '← Trước', exact: true }).click();
  await expect(cards(page)).toHaveCount(24);
  expect(await cards(page).locator('h3').allTextContents()).toEqual(first);
});

test('public library has no automated WCAG A/AA violations and a keyboard bypass', async ({ page }) => {
  const reports = [];
  for (const path of ['/bai-tap', '/bai-tap?q=khong+ta', '/bai-tap?q=not-an-exercise', '/bai-tap/squat-khong-ta', '/bai-tap/missing']) {
    await page.goto(url + path);
    if (path === '/bai-tap') {
      await page.keyboard.press('Tab'); await expect(page.getByRole('link', { name: 'Bỏ qua điều hướng' })).toBeFocused();
      await page.keyboard.press('Enter'); await expect(page.getByRole('main')).toBeFocused();
    }
    await page.addScriptTag({ path: axeScript });
    const result = await page.evaluate(async () => {
      const { violations } = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
      return violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }));
    });
    reports.push({ path, violations: result }); expect(result, path + '\n' + JSON.stringify(result)).toEqual([]);
  }
  await writeFile('.local/public-accessibility.json', JSON.stringify({ checkedAt: new Date().toISOString(), reports }, null, 2));
});

test('Catalog remains usable while disabled private APIs fail closed', async ({ page, context }) => {
  const requests = []; page.on('request', request => requests.push(request.url()));
  await page.goto(url + '/bai-tap'); await expect(cards(page)).toHaveCount(24);
  for (const path of ['/api/v1/auth/login', '/api/v1/me', '/api/v1/pose/capabilities', '/api/v1/admin/exercises']) {
    const response = await context.request.get(url + path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(503); expect(response.headers()['cache-control']).toBe('no-store');
    expect(await response.text()).not.toMatch(/accessToken|DATABASE_URL|PRIVATE KEY/);
  }
  for (const path of ['/app', '/app/tap-ai', '/ban-do-co-the', '/hoi-dap']) {
    await page.goto(url + path); await expect(page).toHaveURL(/\/dang-nhap\?next=/);
    expect(new URL(page.url()).searchParams.get('next')).toBe(path);
    await expect(page.getByRole('heading', { name: 'Đăng nhập SmartGym', exact: true })).toBeVisible();
  }
  expect((await context.request.get(url + '/internal/v1/identity/jwks')).status()).toBe(404);
  expect((await context.request.post(url + '/api/v1/chat', { data: { message: 'Hỏi về squat', task: 'knowledge' } })).status()).toBe(503);
  await page.goto(url + '/bai-tap?q=khong+ta'); await openSquat(page);
  await expect(page.getByRole('heading', { name: 'Cách thực hiện' })).toBeVisible();
  expect(requests.filter(value => /^https?:/.test(value)).every(value => new URL(value).origin === url)).toBe(true);
});

test('shared filters and canonical detail keep identity while sitemap stays within public scope', async ({ page, context }) => {
  await page.goto(url + '/bai-tap?q=khong+ta&muscleGroupId=quadriceps&equipmentId=bodyweight');
  await expect(page.getByRole('searchbox')).toHaveValue('khong ta');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await openSquat(page); await expect(page).toHaveTitle('Squat không tạ — SmartGym');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://smartgym.example.test/bai-tap/squat-khong-ta');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://smartgym.example.test/bai-tap/squat-khong-ta');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /./);
  const bot = await context.request.get(page.url(), { headers: { 'User-Agent': 'Twitterbot/1.0' } });
  expect((await bot.text()).split('</head>')[0]).toContain('rel="canonical" href="https://smartgym.example.test/bai-tap/squat-khong-ta"');
  const sitemap = await context.request.get(url + '/sitemap.xml'); expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  for (const path of ['/', '/dang-nhap', '/dang-ky']) expect(xml).toContain('<loc>https://smartgym.example.test' + path + '</loc>');
  expect(xml.match(/<loc>/g)).toHaveLength(3);
  expect(xml).not.toMatch(/\/admin|\/bai-tap\/|[?]q=/);
});

test.describe('signed-in muscle map through Gateway', () => {
  let stack;
  test.beforeAll(async () => { test.setTimeout(180000); stack = await startAuthStack(); });
  test.afterAll(async () => { test.setTimeout(90000); await stack?.stop(); });
  async function signIn(context) {
    const headers = { Origin: stack.url, 'X-SmartGym-CSRF': '1' };
    const credentials = { email: 'map-' + randomUUID() + '@example.test', password: 'SmartGym map browser 123!' };
    expect((await context.request.post(stack.url + '/api/v1/auth/register', { headers, data: { ...credentials, displayName: 'Người xem bản đồ' } })).status()).toBe(202);
    const token = new URLSearchParams(new URL(await stack.mailLink(credentials.email, 'verify')).hash.slice(1)).get('token');
    expect((await context.request.post(stack.url + '/api/v1/auth/verify-email', { headers, data: { token } })).status()).toBe(204);
    expect((await context.request.post(stack.url + '/api/v1/auth/login', { headers, data: credentials })).status()).toBe(200);
  }
  test('keyboard moves inside each body side and activates matching Catalog filters', async ({ page, context }) => {
    await signIn(context); await page.goto(stack.url + '/ban-do-co-the?equipmentId=bodyweight');
    const front = page.getByRole('group', { name: 'Mặt trước cơ thể', exact: true });
    const shoulder = front.getByRole('button', { name: 'Vai', exact: true });
    await shoulder.focus(); await page.keyboard.press('ArrowRight');
    await expect(front.getByRole('button', { name: 'Ngực', exact: true })).toBeFocused();
    const back = page.getByRole('group', { name: 'Mặt sau cơ thể', exact: true });
    const backButtons = back.getByRole('button'); await backButtons.first().focus(); await page.keyboard.press('ArrowRight');
    await expect(backButtons.nth(1)).toBeFocused();
    await front.getByRole('button', { name: 'Ngực', exact: true }).focus(); await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/bai-tap\?.*muscleGroupId=chest/);
    expect(new URL(page.url()).searchParams.get('equipmentId')).toBe('bodyweight');
    await expect(cards(page).first()).toBeVisible();
  });
  test('touch selection resets pagination and the map reflows on small screens', async ({ page, context, browser }) => {
    await signIn(context); await page.goto(stack.url + '/ban-do-co-the?page=2');
    await page.getByRole('group', { name: 'Mặt trước cơ thể', exact: true }).getByRole('button', { name: 'Đùi trước', exact: true }).locator('path').first().click();
    await expect(page).toHaveURL(/\/bai-tap\?.*muscleGroupId=quadriceps/);
    expect(new URL(page.url()).searchParams.has('page')).toBe(false);
    await expect(cards(page).filter({ hasText: 'Squat không tạ' })).toBeVisible();
    const mobile = await browser.newContext({ storageState: await context.storageState(), ignoreHTTPSErrors: true, hasTouch: true, isMobile: true, viewport: { width: 320, height: 740 } });
    try {
      const touch = await mobile.newPage(); await touch.goto(stack.url + '/ban-do-co-the');
      await touch.getByRole('group', { name: 'Mặt trước cơ thể', exact: true }).getByRole('button', { name: 'Đùi trước', exact: true }).locator('path').first().tap();
      await expect(cards(touch).filter({ hasText: 'Squat không tạ' })).toBeVisible();
      expect(await touch.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    } finally { await mobile.close(); }
    await page.goto(stack.url + '/ban-do-co-the');
    for (const width of [320, 640, 1024, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width); }
  });
  test('unmapped groups remain reachable without JavaScript', async ({ page, context, browser }) => {
    await signIn(context); await stack.catalogDb.query('UPDATE muscle_groups SET svg_regions=$2::jsonb WHERE id=$1', ['quadriceps', '["unknown_geometry"]']);
    const noJs = await browser.newContext({ storageState: await context.storageState(), ignoreHTTPSErrors: true, javaScriptEnabled: false });
    try {
      await page.goto(stack.url + '/ban-do-co-the');
      await expect(page.getByRole('group', { name: 'Mặt trước cơ thể', exact: true }).getByRole('button', { name: 'Đùi trước', exact: true })).toHaveCount(0);
      const fallback = await noJs.newPage(); await fallback.goto(stack.url + '/ban-do-co-the');
      await fallback.getByRole('navigation', { name: 'Danh sách nhóm cơ' }).getByRole('link', { name: 'Đùi trước', exact: true }).click();
      await expect(fallback).toHaveURL(/muscleGroupId=quadriceps/);
      await expect(cards(fallback).filter({ hasText: 'Squat không tạ' })).toBeVisible();
    } finally { await noJs.close(); await stack.catalogDb.query('UPDATE muscle_groups SET svg_regions=$2::jsonb WHERE id=$1', ['quadriceps', '[]']); }
  });
});
