import { websiteOrigin } from '../catalog-public';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET() {
  const origin = websiteOrigin();
  if (!origin) return new Response(null, { status: 404, headers: noStore });
  const paths = ['/', '/dang-nhap', '/dang-ky'];
  const entries = paths.map(path => `<url><loc>${origin}${path}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`, {
    headers: { ...noStore, 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
