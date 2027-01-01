import { test } from 'node:test';
import assert from 'node:assert/strict';
import kwacha, { formatKwacha, parseKwacha, detectNetwork, formatZMNumber } from '../index.mjs';

test('ESM named imports work', () => {
  assert.equal(formatKwacha(123456), 'K1,234.56');
  assert.equal(parseKwacha('K1,234.56'), 123456);
  assert.equal(detectNetwork('0961234567'), 'MTN');
  assert.equal(formatZMNumber('0971234567'), '097 123 4567');
});

test('ESM default export is the full API', () => {
  assert.equal(typeof kwacha.feeCalculator, 'function');
  assert.equal(kwacha.NGWEE_PER_KWACHA, 100);
});
