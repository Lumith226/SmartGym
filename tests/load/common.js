// Shared settings for the k6 load scripts (T75). Run against the local stack through the edge:
//   k6 run -e BASE_URL=https://127.0.0.1:3100 -e LOAD_EMAIL=... -e LOAD_PASSWORD=... tests/load/library.js
// The account must be a verified test account (for example from the seed data), never a real one.
// Raw k6 output belongs under .local/load/, not in the repository.
import http from 'k6/http';
import { check, fail } from 'k6';

export const BASE_URL = __ENV.BASE_URL || 'https://127.0.0.1:3100';
export const ORIGIN = __ENV.ORIGIN || BASE_URL;
export const JSON_HEADERS = { 'content-type': 'application/json', accept: 'application/json', origin: ORIGIN, 'sec-fetch-site': 'same-origin' };

/** Signs in once and returns the cookie jar header for the session. */
export function signIn() {
  const email = __ENV.LOAD_EMAIL, password = __ENV.LOAD_PASSWORD;
  if (!email || !password) fail('LOAD_EMAIL and LOAD_PASSWORD are required');
  const res = http.post(BASE_URL + '/api/v1/auth/login', JSON.stringify({ email, password }), { headers: JSON_HEADERS, tags: { name: 'login' } });
  if (!check(res, { 'login 200': r => r.status === 200 })) fail('Sign-in failed with ' + res.status);
  return res.cookies;
}

/** Thresholds shared by every scenario: p95 latency and error rate. */
export const thresholds = (p95Ms) => ({
  http_req_failed: ['rate<0.01'],
  http_req_duration: ['p(95)<' + p95Ms],
  checks: ['rate>0.99'],
});
