// Sign-in throughput (T75). The Gateway allows 30 sign-ins per IP per minute and Nginx limits too,
// so from one machine this measures latency at that budget; 429 above it is the expected answer.
import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL, JSON_HEADERS } from './common.js';

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: { login: { executor: 'constant-arrival-rate', rate: Number(__ENV.RATE || 25), timeUnit: '1m', duration: '2m', preAllocatedVUs: 5 } },
  thresholds: { 'http_req_duration{expected_response:true}': ['p(95)<800'], checks: ['rate>0.99'] },
};

export default function () {
  const res = http.post(BASE_URL + '/api/v1/auth/login', JSON.stringify({ email: __ENV.LOAD_EMAIL, password: __ENV.LOAD_PASSWORD }),
    { headers: JSON_HEADERS, tags: { name: 'login' } });
  check(res, { 'login 200 or rate limited': r => r.status === 200 || r.status === 429 });
}
