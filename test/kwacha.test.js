'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  formatKwacha,
  parseKwacha,
  toNgwee,
  fromNgwee,
  add,
  subtract,
  multiply,
  percent,
  splitAmount,
  validateZMNumber,
  normalizeZMNumber,
  formatZMNumber,
  detectNetwork,
  feeCalculator,
} = require('../index.js');

test('formatKwacha formats zero, ngwee-only, and thousands', () => {
  assert.equal(formatKwacha(0), 'K0.00');
  assert.equal(formatKwacha(5), 'K0.05');
  assert.equal(formatKwacha(50), 'K0.50');
  assert.equal(formatKwacha(100), 'K1.00');
  assert.equal(formatKwacha(123456), 'K1,234.56');
  assert.equal(formatKwacha(100000000), 'K1,000,000.00');
  assert.equal(formatKwacha(123456789012), 'K1,234,567,890.12');
});

test('formatKwacha rejects negative, fractional, and non-number input', () => {
  assert.throws(() => formatKwacha(-1), RangeError);
  assert.throws(() => formatKwacha(10.5), TypeError);
  assert.throws(() => formatKwacha('100'), TypeError);
  assert.throws(() => formatKwacha(NaN), TypeError);
  assert.throws(() => formatKwacha(undefined), TypeError);
});

test('parseKwacha parses the documented shapes', () => {
  assert.equal(parseKwacha('K1,234.56'), 123456);
  assert.equal(parseKwacha('K 1,234.56'), 123456);
  assert.equal(parseKwacha('ZMW 1,234.56'), 123456);
  assert.equal(parseKwacha('zmw1,234.56'), 123456);
  assert.equal(parseKwacha('1234.56'), 123456);
  assert.equal(parseKwacha('1234'), 123400);
  assert.equal(parseKwacha('K0.05'), 5);
  assert.equal(parseKwacha('K0.00'), 0);
  assert.equal(parseKwacha('  K10.5  '), 1050);
  assert.equal(parseKwacha('K1,000,000.00'), 100000000);
});

test('parseKwacha round-trips with formatKwacha', () => {
  for (const ngwee of [0, 1, 99, 100, 101, 123456, 100000000, 987654321]) {
    assert.equal(parseKwacha(formatKwacha(ngwee)), ngwee);
  }
});

test('parseKwacha rejects negative, malformed, and over-precise input', () => {
  assert.throws(() => parseKwacha('-K5.00'), TypeError);
  assert.throws(() => parseKwacha(''), TypeError);
  assert.throws(() => parseKwacha('K'), TypeError);
  assert.throws(() => parseKwacha('abc'), TypeError);
  assert.throws(() => parseKwacha('K1,23.45'), TypeError); // bad comma placement
  assert.throws(() => parseKwacha('K1.234'), TypeError); // fractions of a ngwee
  assert.throws(() => parseKwacha('K1.'), TypeError);
  assert.throws(() => parseKwacha('.50'), TypeError);
  assert.throws(() => parseKwacha(1234), TypeError);
});

test('toNgwee converts numbers and strings, rounding half-up', () => {
  assert.equal(toNgwee(0), 0);
  assert.equal(toNgwee(12.34), 1234);
  assert.equal(toNgwee('12.34'), 1234);
  assert.equal(toNgwee('12.345'), 1235); // half a ngwee rounds up
  assert.equal(toNgwee('12.344'), 1234);
  assert.equal(toNgwee('12.3451'), 1235);
  assert.equal(toNgwee(1), 100);
  assert.equal(toNgwee('0.01'), 1);
  assert.equal(toNgwee('0.005'), 1);
  assert.equal(toNgwee('0.004'), 0);
});

test('toNgwee rejects negative and invalid input', () => {
  assert.throws(() => toNgwee(-1), RangeError);
  assert.throws(() => toNgwee('-5'), TypeError);
  assert.throws(() => toNgwee('abc'), TypeError);
  assert.throws(() => toNgwee(NaN), TypeError);
  assert.throws(() => toNgwee(Infinity), TypeError);
  assert.throws(() => toNgwee(null), TypeError);
});

test('fromNgwee converts back to a kwacha number', () => {
  assert.equal(fromNgwee(0), 0);
  assert.equal(fromNgwee(5), 0.05);
  assert.equal(fromNgwee(123456), 1234.56);
  assert.throws(() => fromNgwee(-100), RangeError);
  assert.throws(() => fromNgwee(1.5), TypeError);
});

test('add sums two or more amounts', () => {
  assert.equal(add(100, 250), 350);
  assert.equal(add(0, 0), 0);
  assert.equal(add(100, 200, 300, 400), 1000);
  assert.throws(() => add(100), TypeError);
  assert.throws(() => add(100, -1), RangeError);
  assert.throws(() => add(100, 1.5), TypeError);
});

test('subtract works and refuses to go negative', () => {
  assert.equal(subtract(500, 200), 300);
  assert.equal(subtract(500, 500), 0);
  assert.equal(subtract(0, 0), 0);
  assert.throws(() => subtract(200, 500), RangeError);
  assert.throws(() => subtract(-1, 0), RangeError);
});

test('multiply rounds half-up to the nearest ngwee', () => {
  assert.equal(multiply(333, 3), 999);
  assert.equal(multiply(100, 0), 0);
  assert.equal(multiply(0, 5), 0);
  assert.equal(multiply(101, 0.5), 51); // 50.5 rounds up
  assert.equal(multiply(103, 0.5), 52); // 51.5 rounds up
  assert.equal(multiply(100, 1.5), 150);
  assert.throws(() => multiply(100, -1), RangeError);
  assert.throws(() => multiply(-100, 2), RangeError);
  assert.throws(() => multiply(100, NaN), TypeError);
});

test('percent rounds half-up to the nearest ngwee', () => {
  assert.equal(percent(10000, 15), 1500);
  assert.equal(percent(10000, 0), 0);
  assert.equal(percent(0, 15), 0);
  assert.equal(percent(333, 10), 33); // 33.3 rounds down
  assert.equal(percent(335, 10), 34); // 33.5 rounds up
  assert.equal(percent(10000, 2.5), 250);
  assert.equal(percent(10000, 100), 10000);
  assert.throws(() => percent(10000, -5), RangeError);
  assert.throws(() => percent(-100, 5), RangeError);
});

test('splitAmount splits fairly and always sums to the original', () => {
  assert.deepEqual(splitAmount(100, 3), [34, 33, 33]);
  assert.deepEqual(splitAmount(1000, 4), [250, 250, 250, 250]);
  assert.deepEqual(splitAmount(2, 3), [1, 1, 0]);
  assert.deepEqual(splitAmount(0, 3), [0, 0, 0]);
  assert.deepEqual(splitAmount(500, 1), [500]);
  for (const [amount, parts] of [[101, 7], [99999, 13], [1, 10], [123456, 9]]) {
    const shares = splitAmount(amount, parts);
    assert.equal(shares.length, parts);
    assert.equal(shares.reduce((a, b) => a + b, 0), amount);
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
  }
  assert.throws(() => splitAmount(100, 0), RangeError);
  assert.throws(() => splitAmount(100, -2), RangeError);
  assert.throws(() => splitAmount(100, 2.5), TypeError);
  assert.throws(() => splitAmount(-100, 2), RangeError);
  // A mistaken huge parts value must throw, not exhaust memory.
  assert.throws(() => splitAmount(100, 1000001), RangeError);
  assert.throws(() => splitAmount(100, 1e9), RangeError);
});

test('formatZMNumber groups numbers for display', () => {
  assert.equal(formatZMNumber('0971234567'), '097 123 4567');
  assert.equal(formatZMNumber('+260971234567'), '097 123 4567');
  assert.equal(formatZMNumber('260 76 123 4567'), '076 123 4567');
  assert.equal(formatZMNumber('095-123-4567'), '095 123 4567');
  assert.equal(
    formatZMNumber('0971234567', { international: true }),
    '+260 97 123 4567'
  );
  assert.equal(
    formatZMNumber('+260761234567', { international: true }),
    '+260 76 123 4567'
  );
  // Display form round-trips back through the other helpers.
  assert.equal(normalizeZMNumber(formatZMNumber('0971234567')), '+260971234567');
  assert.equal(validateZMNumber(formatZMNumber('0971234567')), true);
  assert.throws(() => formatZMNumber('12345'), TypeError);
  assert.throws(() => formatZMNumber(null), TypeError);
  assert.throws(() => formatZMNumber('0971234567', null), TypeError);
});

test('validateZMNumber accepts Zambian mobile shapes', () => {
  for (const valid of [
    '0971234567',
    '0771234567',
    '0571234567',
    '0961234567',
    '0761234567',
    '0951234567',
    '0751234567',
    '+260971234567',
    '260971234567',
    '+260 97 123 4567',
    '097-123-4567',
    '(097) 123 4567',
  ]) {
    assert.equal(validateZMNumber(valid), true, valid);
  }
});

test('validateZMNumber rejects invalid numbers without throwing', () => {
  for (const invalid of [
    '',
    '12345',
    '097123456', // too short
    '09712345678', // too long
    '+26097123456', // too short
    '+12345678901', // not Zambia
    '0211234567', // landline shape, not mobile
    'abcdefghij',
    null,
    undefined,
    971234567,
  ]) {
    assert.equal(validateZMNumber(invalid), false, String(invalid));
  }
});

test('normalizeZMNumber returns +260 international format', () => {
  assert.equal(normalizeZMNumber('0971234567'), '+260971234567');
  assert.equal(normalizeZMNumber('+260971234567'), '+260971234567');
  assert.equal(normalizeZMNumber('260 97 123 4567'), '+260971234567');
  assert.equal(normalizeZMNumber('076-123-4567'), '+260761234567');
  assert.throws(() => normalizeZMNumber('12345'), TypeError);
  assert.throws(() => normalizeZMNumber(null), TypeError);
});

test('detectNetwork uses the prefix hint for each network', () => {
  assert.equal(detectNetwork('0971234567'), 'Airtel');
  assert.equal(detectNetwork('0771234567'), 'Airtel');
  assert.equal(detectNetwork('0571234567'), 'Airtel');
  assert.equal(detectNetwork('0961234567'), 'MTN');
  assert.equal(detectNetwork('+260761234567'), 'MTN');
  assert.equal(detectNetwork('0951234567'), 'Zamtel');
  assert.equal(detectNetwork('0751234567'), 'Zamtel');
});

test('detectNetwork returns null for unknown prefixes and invalid input', () => {
  assert.equal(detectNetwork('0981234567'), null); // valid shape, unknown prefix
  assert.equal(detectNetwork('12345'), null);
  assert.equal(detectNetwork(''), null);
  assert.equal(detectNetwork(null), null);
});

test('feeCalculator computes a plain percentage fee', () => {
  assert.deepEqual(feeCalculator(10000, 2), {
    amount: 10000,
    fee: 200,
    total: 10200,
    netAfterFee: 9800,
  });
  assert.equal(feeCalculator(0, 2).fee, 0);
  assert.equal(feeCalculator(10000, 0).fee, 0);
  assert.equal(feeCalculator(333, 10).fee, 33); // rounds down
  assert.equal(feeCalculator(335, 10).fee, 34); // half rounds up
});

test('feeCalculator applies min and max caps in ngwee', () => {
  assert.equal(feeCalculator(10000, 2, { min: 500 }).fee, 500);
  assert.equal(feeCalculator(100000, 2, { max: 1000 }).fee, 1000);
  assert.equal(feeCalculator(10000, 2, { min: 100, max: 1000 }).fee, 200);
  assert.equal(feeCalculator(10000, 2, { min: 200, max: 200 }).fee, 200);
  const capped = feeCalculator(100000, 2, { max: 1000 });
  assert.equal(capped.total, 101000);
  assert.equal(capped.netAfterFee, 99000);
});

test('feeCalculator rejects invalid input', () => {
  assert.throws(() => feeCalculator(-100, 2), RangeError);
  assert.throws(() => feeCalculator(10000, -2), RangeError);
  assert.throws(() => feeCalculator(10000, 2, { min: 1000, max: 500 }), RangeError);
  assert.throws(() => feeCalculator(10000, 2, { min: -1 }), RangeError);
  assert.throws(() => feeCalculator(10000, 2, { max: 1.5 }), TypeError);
  assert.throws(() => feeCalculator(10000, 2, null), TypeError);
});
