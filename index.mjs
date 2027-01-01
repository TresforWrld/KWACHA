// ESM entry point. The implementation lives in index.js (CommonJS);
// this wrapper re-exports it so both of these work:
//
//   const { formatKwacha } = require('kwacha');
//   import { formatKwacha } from 'kwacha';
import kwacha from './index.js';

export const {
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
} = kwacha;

export default kwacha;
