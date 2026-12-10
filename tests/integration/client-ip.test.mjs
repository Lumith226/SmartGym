import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENT_IP_HEADER, clientIp, parseTrustedFingerprints } from '../../backend/apps/gateway/src/bff/client-ip.mjs';

const gateway = 'AA:'.repeat(31) + 'AA';
const other = 'BB:'.repeat(31) + 'BB';
const request = ({ remote = '10.0.0.7', authorized = true, fingerprint = gateway, header } = {}) => ({
  socket: { remoteAddress: remote, authorized, getPeerCertificate: () => ({ fingerprint256: fingerprint }) },
  headers: header === undefined ? {} : { [CLIENT_IP_HEADER]: header },
});

test('uses the forwarded address only from a peer that proved to be the gateway', () => {
  assert.equal(clientIp(request({ header: '203.0.113.9' }), [gateway]), '203.0.113.9');
  assert.equal(clientIp(request({ header: '2001:db8::1' }), [gateway]), '2001:db8::1');
});

test('ignores the header from any other peer', () => {
  assert.equal(clientIp(request({ header: '203.0.113.9', fingerprint: other }), [gateway]), '10.0.0.7');
  assert.equal(clientIp(request({ header: '203.0.113.9', authorized: false }), [gateway]), '10.0.0.7');
  assert.equal(clientIp(request({ header: '203.0.113.9' }), []), '10.0.0.7');
});

test('rejects a malformed forwarded address and normalizes IPv4-mapped sockets', () => {
  assert.equal(clientIp(request({ header: 'not-an-ip' }), [gateway]), '10.0.0.7');
  assert.equal(clientIp(request({ remote: '::ffff:192.0.2.4' }), []), '192.0.2.4');
});

test('validates the fingerprint allowlist', () => {
  assert.deepEqual(parseTrustedFingerprints(undefined), []);
  assert.deepEqual(parseTrustedFingerprints(JSON.stringify([gateway])), [gateway]);
  assert.throws(() => parseTrustedFingerprints('["nope"]'));
  assert.throws(() => parseTrustedFingerprints('{'));
});
