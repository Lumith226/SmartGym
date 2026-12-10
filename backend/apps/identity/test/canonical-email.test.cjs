const test = require('node:test');
const assert = require('node:assert/strict');

test('Gmail spellings of one mailbox share one canonical address', async () => {
  const { canonicalEmail } = await import('../dist/modules/accounts/identity.service.js');
  assert.equal(canonicalEmail('An.Ph452@Gmail.com'), 'anph452@gmail.com');
  assert.equal(canonicalEmail('anph452+gym@googlemail.com'), 'anph452@gmail.com');
  assert.equal(canonicalEmail(' Someone@Example.com '), 'someone@example.com');
  assert.equal(canonicalEmail('first.last@example.com'), 'first.last@example.com');
});
