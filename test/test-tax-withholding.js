import assert from 'node:assert/strict';
import { TaxWithholdingRouter } from '../dist/index.js';

const router = new TaxWithholdingRouter();
router.registerRule({ jurisdictionCode: 'US-CA', taxAuthorityVault: 'GTAXVAULTUSCA000000000000000000000000000000000000000001', withholdingRateBps: 2500 });
router.registerRule({ jurisdictionCode: 'DE-NW', taxAuthorityVault: 'GTAXVAULTDENW000000000000000000000000000000000000000002', withholdingRateBps: 3000 });

const batch = router.computeAtomicSplitBatch([
  { employeePublicKey: 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE', jurisdictionCode: 'US-CA', grossSalaryUsdc: 10000 },
  { employeePublicKey: 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7', jurisdictionCode: 'DE-NW', grossSalaryUsdc: 8000 },
]);
assert.strictEqual(batch.instructions.length, 2);
assert.strictEqual(batch.totalTaxUsdc, 4900);
assert.strictEqual(batch.totalNetUsdc, 13100);
assert.strictEqual(batch.batchAuditHash.length, 64);
assert.throws(() => router.computeAtomicSplitBatch([{ employeePublicKey: 'G1', jurisdictionCode: 'UNKNOWN', grossSalaryUsdc: 1000 }]));
console.log('✅ Automated tax withholding split routing verified!');
