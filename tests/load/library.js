// Public exercise library: list pages with keyset cursors and search (T75).
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, thresholds } from './common.js';

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: { browse: { executor: 'ramping-vus', stages: [
    { duration: '30s', target: Number(__ENV.VUS || 20) }, { duration: '1m', target: Number(__ENV.VUS || 20) }, { duration: '15s', target: 0 }] } },
  thresholds: thresholds(300),
};

const QUERIES = ['', 'squat', 'push', 'ngực', 'chan'];
export default function () {
  const q = QUERIES[Math.floor(Math.random() * QUERIES.length)];
  const first = http.get(BASE_URL + '/api/v1/exercises?limit=24' + (q ? '&q=' + encodeURIComponent(q) : ''), { tags: { name: 'exercises' } });
  check(first, { 'list 200': r => r.status === 200 });
  const cursor = first.status === 200 ? first.json('nextCursor') : null;
  if (cursor) check(http.get(BASE_URL + '/api/v1/exercises?limit=24&cursor=' + encodeURIComponent(cursor), { tags: { name: 'exercises-next' } }),
    { 'next page 200': r => r.status === 200 });
  sleep(1);
}
