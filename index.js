'use strict';

/**
 * KWACHA — a small, zero-dependency library for Zambian money.
 *
 * All money amounts are handled as integer ngwee (100 ngwee = K1).
 * Working in integer ngwee avoids the rounding errors that come from
 * doing money maths with floating-point kwacha values.
 *
 * Rules that apply across the library:
 * - Amounts must be non-negative safe integers (in ngwee) unless a
 *   function says otherwise. Negative amounts are rejected.
 * - Where a calculation can produce a fraction of a ngwee
 *   (multiply, percent, feeCalculator, toNgwee), the result is
 *   rounded half-up to the nearest ngwee: 0.5 ngwee rounds up to 1.
 */

const NGWEE_PER_KWACHA = 100;

// Prefix hints only. A number can be ported between networks, so the
// prefix tells you which network the number was originally issued by,
// not necessarily the network it is on today.
const NETWORK_PREFIXES = Object.freeze({
  Airtel: Object.freeze(['097', '077', '057']),
  MTN: Object.freeze(['096', '076']),
  Zamtel: Object.freeze(['095', '075']),
});

function assertNgwee(value, name) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new TypeError(`${name} must be an integer number of ngwee`);
  }
  if (value < 0) {
    throw new RangeError(`${name} must not be negative`);
  }
  return value;
}

function assertNonNegativeFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number`);
  }
  if (value < 0) {
    throw new RangeError(`${name} must not be negative`);
  }
  return value;
}

/** Round half-up: 0.5 goes up. Input is always non-negative here. */
function roundHalfUp(value) {
  return Math.floor(value + 0.5);
}

function assertSafeResult(value, what) {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${what} exceeds the safe integer range`);
  }
  return value;
}

/**
 * Format integer ngwee as a kwacha string with thousands separators
 * and exactly two decimal places.
 *
 * formatKwacha(123456) === 'K1,234.56'
 * formatKwacha(0) === 'K0.00'
 * formatKwacha(5) === 'K0.05'
 */
function formatKwacha(ngwee) {
  assertNgwee(ngwee, 'ngwee');
  const kwacha = Math.floor(ngwee / NGWEE_PER_KWACHA);
  const remainder = ngwee % NGWEE_PER_KWACHA;
  const grouped = String(kwacha).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `K${grouped}.${String(remainder).padStart(2, '0')}`;
}

/**
 * Parse a kwacha string into integer ngwee.
 *
 * Accepted: 'K1,234.56', 'K 1,234.56', 'ZMW 1,234.56', '1234.56',
 * '1234', 'K0.05'. Thousands commas, when present, must be correctly
 * placed. At most two decimal places are accepted — more would mean
 * silently dropping fractions of a ngwee, so it is rejected instead.
 * Negative amounts are rejected.
 *
 * parseKwacha('K1,234.56') === 123456
 */
function parseKwacha(input) {
  if (typeof input !== 'string') {
    throw new TypeError('input must be a string');
  }
  const text = input.trim().replace(/^(?:ZMW|K)\s*/i, '');
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) {
    throw new TypeError(`cannot parse kwacha amount: ${JSON.stringify(input)}`);
  }
  const kwachaPart = match[1].replace(/,/g, '');
  const ngweePart = (match[2] || '').padEnd(2, '0');
  // Build the integer from digit strings so large values stay exact
  // until the safe-integer check.
  const ngwee = Number(kwachaPart) * NGWEE_PER_KWACHA + Number(ngweePart);
  return assertSafeResult(ngwee, 'parsed amount');
}

/**
 * Convert a kwacha value (number or numeric string) to integer ngwee,
 * rounding half-up to the nearest ngwee.
 *
 * toNgwee(12.34) === 1234
 * toNgwee('12.345') === 1235  (half a ngwee rounds up)
 * toNgwee(0) === 0
 *
 * Note: passing a number means the value has already been through
 * floating point (e.g. 0.1 + 0.2). Prefer strings, or keep amounts in
 * ngwee from the start.
 */
function toNgwee(kwacha) {
  let text;
  if (typeof kwacha === 'number') {
    assertNonNegativeFinite(kwacha, 'kwacha');
    text = String(kwacha);
    if (/[eE]/.test(text)) {
      // Very large/small numbers in exponent form: fall back to maths.
      return assertSafeResult(roundHalfUp(kwacha * NGWEE_PER_KWACHA), 'converted amount');
    }
  } else if (typeof kwacha === 'string') {
    text = kwacha.trim();
    if (!/^\d+(?:\.\d+)?$/.test(text)) {
      throw new TypeError(`cannot parse kwacha value: ${JSON.stringify(kwacha)}`);
    }
  } else {
    throw new TypeError('kwacha must be a number or a numeric string');
  }

  const [whole, fraction = ''] = text.split('.');
  let ngwee = Number(whole) * NGWEE_PER_KWACHA + Number(fraction.slice(0, 2).padEnd(2, '0'));
  // Round half-up on anything beyond two decimal places.
  if (fraction.length > 2 && fraction[2] >= '5') {
    ngwee += 1;
  }
  return assertSafeResult(ngwee, 'converted amount');
}

/**
 * Convert integer ngwee back to a kwacha number.
 *
 * fromNgwee(123456) === 1234.56
 *
 * The result is a floating-point number; use it for display or for
 * handing to other systems, not for further money maths. Use
 * formatKwacha() when you need an exact display string.
 */
function fromNgwee(ngwee) {
  assertNgwee(ngwee, 'ngwee');
  return ngwee / NGWEE_PER_KWACHA;
}

/**
 * Add two or more ngwee amounts.
 * add(100, 250) === 350
 */
function add(...amounts) {
  if (amounts.length < 2) {
    throw new TypeError('add requires at least two amounts');
  }
  let total = 0;
  amounts.forEach((amount, i) => {
    assertNgwee(amount, `amounts[${i}]`);
    total += amount;
  });
  return assertSafeResult(total, 'sum');
}

/**
 * Subtract one ngwee amount from another. The result must not be
 * negative — subtracting more than you have throws a RangeError
 * instead of quietly producing a negative amount.
 *
 * subtract(500, 200) === 300
 */
function subtract(a, b) {
  assertNgwee(a, 'a');
  assertNgwee(b, 'b');
  if (b > a) {
    throw new RangeError('subtract would produce a negative amount');
  }
  return a - b;
}

/**
 * Multiply an ngwee amount by a factor (e.g. quantity or exchange
 * rate), rounding half-up to the nearest ngwee.
 *
 * multiply(333, 3) === 999
 * multiply(101, 0.5) === 51  (50.5 ngwee rounds up)
 */
function multiply(ngwee, factor) {
  assertNgwee(ngwee, 'ngwee');
  assertNonNegativeFinite(factor, 'factor');
  return assertSafeResult(roundHalfUp(ngwee * factor), 'product');
}

/**
 * Take a percentage of an ngwee amount, rounding half-up to the
 * nearest ngwee.
 *
 * percent(10000, 15) === 1500   (15% of K100.00 is K15.00)
 * percent(333, 10) === 33       (33.3 ngwee rounds down)
 * percent(335, 10) === 34       (33.5 ngwee rounds up)
 */
function percent(ngwee, percentValue) {
  assertNgwee(ngwee, 'ngwee');
  assertNonNegativeFinite(percentValue, 'percentValue');
  return assertSafeResult(roundHalfUp((ngwee * percentValue) / 100), 'percentage');
}

/**
 * Split an ngwee amount into `parts` fair shares. Shares differ by at
 * most 1 ngwee; the leftover ngwee go one each to the first shares.
 * The shares always sum back to the original amount.
 *
 * splitAmount(100, 3) // [34, 33, 33]
 * splitAmount(1000, 4) // [250, 250, 250, 250]
 * splitAmount(2, 3) // [1, 1, 0]
 *
 * `parts` is capped at 1,000,000 so a mistaken huge value throws a
 * RangeError instead of exhausting memory building the shares array.
 */
const MAX_SPLIT_PARTS = 1000000;

function splitAmount(ngwee, parts) {
  assertNgwee(ngwee, 'ngwee');
  if (typeof parts !== 'number' || !Number.isSafeInteger(parts)) {
    throw new TypeError('parts must be an integer');
  }
  if (parts < 1) {
    throw new RangeError('parts must be at least 1');
  }
  if (parts > MAX_SPLIT_PARTS) {
    // Guard against accidentally allocating an enormous array
    // (e.g. splitAmount(100, 1e9) would exhaust memory).
    throw new RangeError(`parts must not exceed ${MAX_SPLIT_PARTS}`);
  }
  const base = Math.floor(ngwee / parts);
  const leftover = ngwee % parts;
  return Array.from({ length: parts }, (_, i) => base + (i < leftover ? 1 : 0));
}

/**
 * Strip spaces, dashes and parentheses from a phone number and return
 * the 9-digit subscriber part, or null if it is not a Zambian mobile
 * number shape.
 *
 * Accepted shapes: '0971234567', '+260971234567', '260971234567',
 * with spaces/dashes allowed, e.g. '+260 97 123 4567'.
 * The subscriber part must be 9 digits starting with 5, 7 or 9
 * (the ranges Zambian mobile prefixes are issued from).
 */
function subscriberDigits(input) {
  if (typeof input !== 'string') return null;
  const compact = input.replace(/[\s\-()]/g, '');
  const match = /^(?:\+260|260|0)([579]\d{8})$/.exec(compact);
  return match ? match[1] : null;
}

/**
 * Is this a valid Zambian mobile number (in shape)? Returns true or
 * false; never throws. This checks format only — it cannot tell you
 * whether the number is registered or reachable.
 *
 * validateZMNumber('0971234567') === true
 * validateZMNumber('+260 97 123 4567') === true
 * validateZMNumber('12345') === false
 */
function validateZMNumber(input) {
  return subscriberDigits(input) !== null;
}

/**
 * Normalise a Zambian mobile number to international format.
 *
 * normalizeZMNumber('0971234567') === '+260971234567'
 * normalizeZMNumber('260 97 123 4567') === '+260971234567'
 *
 * Throws a TypeError for anything that is not a valid Zambian mobile
 * number shape.
 */
function normalizeZMNumber(input) {
  const digits = subscriberDigits(input);
  if (digits === null) {
    throw new TypeError(`not a valid Zambian mobile number: ${JSON.stringify(input)}`);
  }
  return `+260${digits}`;
}

/**
 * Format a Zambian mobile number for display, grouped for reading.
 * Accepts any shape validateZMNumber accepts.
 *
 * formatZMNumber('0971234567') === '097 123 4567'
 * formatZMNumber('+260971234567') === '097 123 4567'
 * formatZMNumber('0971234567', { international: true }) === '+260 97 123 4567'
 *
 * Use normalizeZMNumber() when you need the compact +260… form for
 * storage or for handing to another system. Throws a TypeError for
 * anything that is not a valid Zambian mobile number shape.
 */
function formatZMNumber(input, options = {}) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object like { international }');
  }
  const digits = subscriberDigits(input);
  if (digits === null) {
    throw new TypeError(`not a valid Zambian mobile number: ${JSON.stringify(input)}`);
  }
  const grouped = `${digits.slice(2, 5)} ${digits.slice(5)}`;
  return options.international
    ? `+260 ${digits.slice(0, 2)} ${grouped}`
    : `0${digits.slice(0, 2)} ${grouped}`;
}

/**
 * Detect the network a Zambian number's prefix was issued by:
 * Airtel 097/077/057, MTN 096/076, Zamtel 095/075.
 *
 * This is a prefix hint only: numbers can be ported between
 * networks, so the current network may differ. Returns null for
 * valid Zambian numbers with an unrecognised prefix and for invalid
 * input.
 *
 * detectNetwork('0971234567') === 'Airtel'
 * detectNetwork('+260761234567') === 'MTN'
 * detectNetwork('0951234567') === 'Zamtel'
 */
function detectNetwork(input) {
  const digits = subscriberDigits(input);
  if (digits === null) return null;
  const localPrefix = `0${digits.slice(0, 2)}`;
  for (const [network, prefixes] of Object.entries(NETWORK_PREFIXES)) {
    if (prefixes.includes(localPrefix)) return network;
  }
  return null;
}

/**
 * Calculate a percentage fee on an amount, with optional minimum and
 * maximum fee caps (in ngwee). The percentage fee is rounded half-up
 * to the nearest ngwee, then clamped to [min, max] when given.
 *
 * This is a generic calculator: you supply the percentage and caps
 * from your own pricing or your provider's current tariff. KWACHA
 * does not hardcode any provider's fees.
 *
 * feeCalculator(10000, 2) // { amount: 10000, fee: 200, total: 10200, netAfterFee: 9800 }
 * feeCalculator(10000, 2, { min: 500 }) // fee raised to the 500 minimum
 * feeCalculator(100000, 2, { max: 1000 }) // fee capped at 1000
 *
 * Returns { amount, fee, total, netAfterFee } in ngwee, where
 * total = amount + fee (fee added on top) and
 * netAfterFee = amount - fee (fee deducted; never below 0).
 */
function feeCalculator(amountNgwee, percentValue, options = {}) {
  assertNgwee(amountNgwee, 'amountNgwee');
  assertNonNegativeFinite(percentValue, 'percentValue');
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object like { min, max }');
  }
  const { min, max } = options;
  if (min !== undefined) assertNgwee(min, 'options.min');
  if (max !== undefined) assertNgwee(max, 'options.max');
  if (min !== undefined && max !== undefined && min > max) {
    throw new RangeError('options.min must not be greater than options.max');
  }

  let fee = roundHalfUp((amountNgwee * percentValue) / 100);
  if (min !== undefined && fee < min) fee = min;
  if (max !== undefined && fee > max) fee = max;
  fee = assertSafeResult(fee, 'fee');

  return {
    amount: amountNgwee,
    fee,
    total: assertSafeResult(amountNgwee + fee, 'total'),
    netAfterFee: Math.max(0, amountNgwee - fee),
  };
}

module.exports = {
  NGWEE_PER_KWACHA,
  NETWORK_PREFIXES,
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
};
