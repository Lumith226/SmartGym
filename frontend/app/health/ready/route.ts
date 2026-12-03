// Liveness and readiness for the Gateway probe and the container healthcheck (`next start`, T67).
export const dynamic = 'force-dynamic';
export function GET(): Response {
  return Response.json({ status: 'ready' }, { headers: { 'cache-control': 'no-store' } });
}
