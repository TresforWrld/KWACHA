# KWACHA

A small, zero-dependency JavaScript library for Zambian money, by
ANICADE TECH (Zambia).

All money is handled as **integer ngwee** (100 ngwee = K1). Keeping
amounts as integers avoids the floating-point errors you get from
doing money maths in kwacha decimals — `0.1 + 0.2 !== 0.3`, but
`10 + 20 === 30` ngwee, always.

## Install

```bash
npm install kwacha
```

Requires Node.js 18 or newer. No dependencies. Works with both
CommonJS and ES modules:

```js
const { formatKwacha } = require('kwacha');
// or
import { formatKwacha } from 'kwacha';
```

## Rules

- Amounts are non-negative integer ngwee. Negative amounts, fractional
  ngwee, and non-numbers are rejected with `TypeError`/`RangeError`
  instead of being silently coerced.
- Where a calculation can produce a fraction of a ngwee
  (`multiply`, `percent`, `feeCalculator`, `toNgwee`), the result is
  **rounded half-up** to the nearest ngwee: 0.5 ngwee rounds up to 1.

## API

### `formatKwacha(ngwee)`

Format integer ngwee as a kwacha string with thousands separators and
exactly two decimal places.

```js
formatKwacha(123456); // 'K1,234.56'
formatKwacha(0); // 'K0.00'
formatKwacha(5); // 'K0.05'
formatKwacha(100000000); // 'K1,000,000.00'
```

### `parseKwacha(string)`

Parse a kwacha string into integer ngwee. Accepts an optional `K` or
`ZMW` prefix, correctly placed thousands commas, and up to two
decimal places. More than two decimal places (fractions of a ngwee)
and negative amounts are rejected.

```js
parseKwacha('K1,234.56'); // 123456
parseKwacha('ZMW 1,234.56'); // 123456
parseKwacha('1234'); // 123400
parseKwacha('K0.05'); // 5
```

### `toNgwee(kwacha)`

Convert a kwacha number or numeric string to integer ngwee, rounding
half-up. Prefer strings — a number has already been through floating
point.

```js
toNgwee(12.34); // 1234
toNgwee('12.345'); // 1235 (half a ngwee rounds up)
toNgwee('0.01'); // 1
```

### `fromNgwee(ngwee)`

Convert integer ngwee back to a kwacha number. The result is a float;
use it for display or for other systems, not for further money maths
(use `formatKwacha` for an exact display string).

```js
fromNgwee(123456); // 1234.56
fromNgwee(5); // 0.05
```

### `add(...amounts)`

Add two or more ngwee amounts.

```js
add(100, 250); // 350
add(100, 200, 300); // 600
```

### `subtract(a, b)`

Subtract ngwee amounts. Throws a `RangeError` if the result would be
negative, rather than quietly producing a negative amount.

```js
subtract(500, 200); // 300
subtract(200, 500); // throws RangeError
```

### `multiply(ngwee, factor)`

Multiply an amount by a factor (quantity, rate, …), rounding half-up
to the nearest ngwee.

```js
multiply(333, 3); // 999
multiply(101, 0.5); // 51 (50.5 ngwee rounds up)
```

### `percent(ngwee, percentValue)`

Take a percentage of an amount, rounding half-up.

```js
percent(10000, 15); // 1500 — 15% of K100.00 is K15.00
percent(335, 10); // 34 — 33.5 ngwee rounds up
```

### `splitAmount(ngwee, parts)`

Split an amount into fair shares that differ by at most 1 ngwee.
Leftover ngwee go one each to the first shares, and the shares always
sum back to the original amount.

```js
splitAmount(100, 3); // [34, 33, 33]
splitAmount(1000, 4); // [250, 250, 250, 250]
splitAmount(2, 3); // [1, 1, 0]
```

`parts` is capped at 1,000,000, so a mistaken huge value throws a
`RangeError` instead of exhausting memory building the shares array.

### `validateZMNumber(input)`

Check whether a string is shaped like a Zambian mobile number.
Accepts local (`0971234567`), international (`+260971234567`,
`260971234567`), and spaced/dashed forms. Returns `true`/`false` and
never throws. This checks format only — it cannot tell you whether
the number is registered or reachable.

```js
validateZMNumber('0971234567'); // true
validateZMNumber('+260 97 123 4567'); // true
validateZMNumber('12345'); // false
```

### `normalizeZMNumber(input)`

Normalise a Zambian mobile number to `+260…` international format.
Throws a `TypeError` for invalid input.

```js
normalizeZMNumber('0971234567'); // '+260971234567'
normalizeZMNumber('076-123-4567'); // '+260761234567'
```

### `formatZMNumber(input, options?)`

Format a Zambian mobile number for display, grouped for reading.
Accepts any shape `validateZMNumber` accepts; throws a `TypeError`
for invalid input. Use `normalizeZMNumber` for the compact form you
store or hand to another system.

```js
formatZMNumber('0971234567'); // '097 123 4567'
formatZMNumber('+260971234567'); // '097 123 4567'
formatZMNumber('0971234567', { international: true }); // '+260 97 123 4567'
```

### `detectNetwork(input)`

Detect which network a number's prefix was issued by:

| Network | Prefixes        |
| ------- | --------------- |
| Airtel  | 097, 077, 057   |
| MTN     | 096, 076        |
| Zamtel  | 095, 075        |

This is a **prefix hint only**: numbers can be ported between
networks, so the network a number is on today may differ. Returns
`null` for valid Zambian numbers with an unrecognised prefix and for
invalid input.

```js
detectNetwork('0971234567'); // 'Airtel'
detectNetwork('+260761234567'); // 'MTN'
detectNetwork('0951234567'); // 'Zamtel'
detectNetwork('0981234567'); // null
```

### `feeCalculator(amountNgwee, percentValue, options?)`

Calculate a percentage fee, with optional minimum/maximum caps in
ngwee (`{ min, max }`). The percentage fee is rounded half-up, then
clamped to the caps. Returns `{ amount, fee, total, netAfterFee }`
in ngwee, where `total = amount + fee` (fee added on top) and
`netAfterFee = amount - fee` (fee deducted, never below 0).

This is a generic calculator: **you** supply the percentage and caps
from your own pricing or your provider's current tariff. KWACHA does
not hardcode any provider's fees. The numbers below are illustrative
examples only, not any provider's actual charges.

```js
feeCalculator(10000, 2);
// { amount: 10000, fee: 200, total: 10200, netAfterFee: 9800 }

feeCalculator(10000, 2, { min: 500 }).fee; // 500 (minimum applied)
feeCalculator(100000, 2, { max: 1000 }).fee; // 1000 (maximum applied)
```

### Constants

```js
NGWEE_PER_KWACHA; // 100
NETWORK_PREFIXES; // { Airtel: ['097', '077', '057'], MTN: [...], Zamtel: [...] }
```

## Tests

```bash
npm test
```

Runs the `node --test` suite covering formatting, parsing, rounding,
splitting, number validation/normalisation, network detection, fees,
and the ESM entry point.

## What this library does not do

- It does not move money or talk to Airtel Money, MTN MoMo, Zamtel
  Kwacha, or any bank. It is maths and formatting only.
- It does not know any provider's current fees — `feeCalculator`
  takes the percentage and caps from your configuration.
- `detectNetwork` is a prefix hint, not a lookup of the network a
  number is currently on (numbers can be ported).
- Negative amounts (debts, balances below zero) are out of scope and
  are rejected.

## License

MIT — Copyright (c) 2026 Tresfor / ANICADE TECH. See [LICENSE](LICENSE).
