// Planner for a signed-in user: plans, schedules and the occurrence calendar (T75).
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, JSON_HEADERS, signIn, thresholds } from './common.js';

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: { planner: { executor: 'constant-vus', vus: Number(__ENV.VUS || 10), duration: '1m30s' } },
  thresholds: thresholds(500),
};

export function setup() { return { cookies: signIn() }; }

export default function ({ cookies }) {
  const jar = http.cookieJar();
  for (const [name, values] of Object.entries(cookies)) jar.set(BASE_URL, name, values[0].value);
  const params = name => ({ headers: JSON_HEADERS, tags: { name } });
  check(http.get(BASE_URL + '/api/v1/workout-plans?limit=20', params('plans')), { 'plans 200': r => r.status === 200 });
  check(http.get(BASE_URL + '/api/v1/workout-schedules?limit=20', params('schedules')), { 'schedules 200': r => r.status === 200 });
  const from = new Date(), to = new Date(from.getTime() + 28 * 86400000);
  check(http.get(BASE_URL + '/api/v1/workout-occurrences?from=' + from.toISOString() + '&to=' + to.toISOString(), params('occurrences')),
    { 'occurrences 200': r => r.status === 200 });
  sleep(1);
}
