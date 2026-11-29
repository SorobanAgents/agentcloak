import assert from 'node:assert';
import { AgentPayrollShield, ViewingKeyManager } from '../dist/index.js';

console.log('🧪 Starting AgentCloak Comprehensive Privacy & B2B Payroll Test Suite...');

const employer = 'GBHM5SCH2R5W5S63HVMQCXOFGCEXPSE2KL4GYRJY7GRTL4MYDB6M2CKY';
const employeeA = 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE';
const employeeB = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';

// 1. Test Viewing Key Generation & Decryption
console.log('Test 1: Viewing Key Lifecycle & AES Encryption...');
const vkey = ViewingKeyManager.generateKey('EMPLOYEE', employeeA, employeeA);
assert.ok(vkey.keyId.startsWith('vkey_employee_'));
assert.strictEqual(vkey.role, 'EMPLOYEE');

const sensitiveSlip = { salary: 6500, designation: 'Principal AI Engineer', bonus: 500 };
const cipherHex = ViewingKeyManager.encryptPayload(sensitiveSlip, vkey.secretSalt);
assert.notStrictEqual(cipherHex, JSON.stringify(sensitiveSlip));

const decryptedSlip = ViewingKeyManager.decryptPayload(cipherHex, vkey.secretSalt);
assert.strictEqual(decryptedSlip.salary, 6500);
assert.strictEqual(decryptedSlip.designation, 'Principal AI Engineer');
console.log('✅ Viewing Key generated and payload encrypted/decrypted successfully!');

// 2. Test Corporate Payroll Shielding (Commitment Generation)
console.log('Test 2: Shielding Corporate Payroll (Generating Zero-Knowledge Commitments)...');
const shield = new AgentPayrollShield(employer);
const employees = [
  { employeePublicKey: employeeA, designation: 'Lead AI Scientist', grossSalaryUsdc: 7500, taxDeductionUsdc: 1500 },
  { employeePublicKey: employeeB, designation: 'Soroban Core Engineer', grossSalaryUsdc: 6000, taxDeductionUsdc: 1200 },
];

const batch = shield.shieldPayroll(employees);
assert.strictEqual(batch.batchId, 1);
assert.strictEqual(batch.totalEmployees, 2);
assert.strictEqual(batch.totalShieldedVolumeUsdc, 10800); // (7500 - 1500) + (6000 - 1200) = 6000 + 4800 = 10800
assert.ok(batch.batchCommitmentHash.length === 64);

const entryA = batch.entries[0];
assert.strictEqual(entryA.netPayoutUsdc, 6000);
assert.ok(entryA.commitmentHash.length === 64);
assert.ok(entryA.blindingFactor.length === 64);
console.log(`✅ Payroll shielded! Total Volume: $${batch.totalShieldedVolumeUsdc} USDC | Batch Hash: ${batch.batchCommitmentHash.slice(0, 16)}...`);

// 3. Test Regulatory Audit Verification
console.log('Test 3: Regulatory Tax Compliance Verification...');
const auditValid = shield.verifyCompliance(1, employeeA, 6000, entryA.blindingFactor);
assert.strictEqual(auditValid.compliant, true);
assert.strictEqual(auditValid.commitmentVerified, true);

const auditInvalid = shield.verifyCompliance(1, employeeA, 9999, entryA.blindingFactor);
assert.strictEqual(auditInvalid.compliant, false);
assert.strictEqual(auditInvalid.commitmentVerified, false);
console.log('✅ Audit compliance verified: Matching declaration passed, tampered declaration rejected!');

// 4. Test Global Protocol Metrics
console.log('Test 4: Protocol Analytics...');
const stats = shield.getProtocolStats();
assert.strictEqual(stats.totalBatches, 1);
assert.strictEqual(stats.totalShieldedEmployees, 2);
assert.strictEqual(stats.totalShieldedVolumeUsdc, 10800);
assert.strictEqual(stats.zeroLeakageGuarantee, true);
console.log(`✅ Protocol stats verified: Batches: ${stats.totalBatches} | Volume: $${stats.totalShieldedVolumeUsdc} | Zero-Leakage: ${stats.zeroLeakageGuarantee}`);

console.log('🎉 All AgentCloak SDK tests passed with 100% precision!');
