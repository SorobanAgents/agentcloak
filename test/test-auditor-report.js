import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import { AuditorTaxReportGenerator, ViewingKeyManager } from '../dist/index.js';

const emp1 = 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE';
const blind = 'a'.repeat(64);
const commit = crypto.createHash('sha256').update(`6000:${blind}:${emp1}`).digest('hex');
const batch = {
  batchId: 1,
  employerPublicKey: 'GBHM5SCH2R5W5S63HVMQCXOFGCEXPSE2KL4GYRJY7GRTL4MYDB6M2CKY',
  totalEmployees: 1,
  totalShieldedVolumeUsdc: 6000,
  batchCommitmentHash: commit,
  status: 'SETTLED',
  createdAt: new Date().toISOString(),
  entries: [{
    employeePublicKey: emp1,
    designation: 'Principal Engineer',
    grossSalaryUsdc: 7500,
    taxDeductionUsdc: 1500,
    netPayoutUsdc: 6000,
    blindingFactor: blind,
    commitmentHash: commit,
    encryptedPayload: 'enc',
    complianceAttestation: 'att',
  }],
};

const auditorKey = ViewingKeyManager.generateKey('AUDITOR', 'GAUDITOR000000000000000000000000000000000000000000000001');
const report = AuditorTaxReportGenerator.generate(batch, auditorKey, '1099-NEC', 2026);
assert.strictEqual(report.allCommitmentsValid, true);
assert.strictEqual(report.totalGrossUsdc, 7500);
assert.strictEqual(report.totalTaxWithheldUsdc, 1500);
assert.strictEqual(report.totalNetPayoutUsdc, 6000);
assert.ok(report.csvContent.includes('1099-NEC,2026,1,'));

const empKey = ViewingKeyManager.generateKey('EMPLOYEE', emp1);
assert.throws(() => AuditorTaxReportGenerator.generate(batch, empKey));
console.log('✅ Auditor Viewing Key 1099-NEC/W-2 report generator verified!');
