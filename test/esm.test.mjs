import { test } from 'node:test';
import assert from 'node:assert/strict';
import kwacha, { formatKwacha, parseKwacha, detectNetwork } from '../index.mjs';

test('ESM named imports work', () => {
  assert.equal(formatKwacha(123456), 'K1,234.56');
  assert.equal(parseKwacha('K1,234.56'), 123456);
  assert.equal(detectNetwork('0961234567'), 'MTN');
});

test('ESM default export is the full API', () => {
  assert.equal(typeof kwacha.feeCalculator, 'function');
  assert.equal(kwacha.NGWEE_PER_KWACHA, 100);
});
