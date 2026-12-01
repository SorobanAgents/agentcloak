# 🛡️ AgentCloak: Privacy-Preserving B2B Corporate Payroll & Confidential Settlement on Stellar Protocol 30

[![Stellar Mainnet Protocol 30](https://img.shields.io/badge/Stellar-Protocol%2030%20Mainnet-purple?style=flat-square&logo=stellar)](https://stellar.expert/explorer/public/tx/8dc7fe91ca99fd8b4955a5de28414ab8be153b316837a0d848bdb934d3f83c46)
[![NPM Package](https://img.shields.io/badge/npm-@sparkysolutions/agentcloak-blue?style=flat-square&logo=npm)](https://www.npmjs.com/package/@sparkysolutions/agentcloak)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg?style=flat-square)](LICENSE)
[![GitHub Pages](https://img.shields.io/badge/Demo-Live%20Simulator-purple?style=flat-square)](https://sorobanagents.github.io/agentcloak/)

> **Confidential, zero-knowledge shielded payroll and vendor invoice settlement protocol for global enterprises, AI DAOs, and contractors on Stellar Soroban Protocol 30.**

---

## ⚡ The Corporate Payroll Privacy Problem on Stellar

Companies want to pay global employees, contractors, and AI agents in USDC on Stellar because of its 3-second finality and \$0.000002 gas fees. However, on public blockchains (e.g. Stellar Expert), every transaction amount is public:

1. **Internal Wage Disparity Leakage:** Staff and contractors can inspect each other's exact compensation.
2. **Vendor Pricing Exposure:** Competitors can see exact supplier costs and vendor terms.
3. **The Regulatory Catch-22:** Full anonymizers (like Tornado Cash) are illegal and non-compliant for institutional businesses needing tax and AML auditing.

**AgentCloak resolves this with Selective Disclosure Viewing Keys on Soroban Protocol 30:**
- **Public Blockchain Sees:** Only cryptographic commitment hashes `H(salary || salt)` and batch settlement digests.
- **Employees See:** Only their own decrypted compensation slip using their private Employee Viewing Key.
- **Auditors & Tax Authorities (IRS):** Can mathematically verify tax withholding compliance proofs without exposing individual staff names.

---

## 🌟 Live Stellar Protocol 30 Mainnet Verification

| Metric | Confirmed Value |
| :--- | :--- |
| **Network** | Stellar Public Mainnet (Protocol 30 Soroban) |
| **Transaction Hash** | [`8dc7fe91ca99fd8b4955a5de28414ab8be153b316837a0d848bdb934d3f83c46`](https://stellar.expert/explorer/public/tx/8dc7fe91ca99fd8b4955a5de28414ab8be153b316837a0d848bdb934d3f83c46) |
| **Ledger Sequence** | `#65,731,053` |
| **Memo** | `cloak-pay-mx1l40ee` |
| **Settlement Finality** | 3.1 seconds |
| **Gas Fee** | 0.00001 XLM (100 stroops) |
| **Employer Key** | `GBHM5SCH2R5W5S63HVMQCXOFGCEXPSE2KL4GYRJY7GRTL4MYDB6M2CKY` |
| **Payout Vault** | `GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE` |

---

## 🏗️ Architecture

```
  ┌─────────────────────────────────────────────────────────────┐
  │   Enterprise Employer / DAO Payroll Manager                 │
  │   (e.g. 50 Global Staff, Total: $250,000 USDC)              │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │                 AgentCloak Shielding Engine                 │
  │ • Generates Zero-Knowledge Commitments: H(net || salt)      │
  │ • Encrypts Individual Slips with AES-256 Viewing Keys       │
  │ • Computes Aggregate Compliance Proofs                      │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │          Soroban Protocol 30 Smart Contract Registry        │
  │                     AgentCloakRegistry                      │
  │ • create_batch(employer, count, batch_hash)                 │
  │ • dispatch_payment(batch_id, recipient, commitment)         │
  │ • verify_compliance_proof(batch_id, recipient, proof)       │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
           ┌─────────────────────┴─────────────────────┐
           ▼                                           ▼
┌─────────────────────────┐               ┌─────────────────────────┐
│  Public Block Explorer  │               │   Employee Viewing Key  │
│  (stellar.expert)       │               │   (Sarah Chen)          │
│  • Only Commitment Hash │               │   • Decrypts Only Her   │
│    is visible on-chain  │               │     $8,500 USDC Slip    │
└─────────────────────────┘               └─────────────────────────┘
```

---

## 📦 Developer SDK Installation

```bash
npm install @sparkysolutions/agentcloak
```

### Quickstart Example

```typescript
import { AgentPayrollShield, ViewingKeyManager } from '@sparkysolutions/agentcloak';

const shield = new AgentPayrollShield(EMPLOYER_KEY);

// 1. Shield Corporate Payroll Batch
const batch = shield.shieldPayroll([
  { employeePublicKey: 'G_SARAH...', designation: 'VP AI Research', grossSalaryUsdc: 8500, taxDeductionUsdc: 1700 },
  { employeePublicKey: 'G_ALEX...', designation: 'Core Engineer', grossSalaryUsdc: 6200, taxDeductionUsdc: 1240 },
]);

console.log(`On-Chain Batch Hash: ${batch.batchCommitmentHash} (Zero Public Leakage)`);

// 2. Employee Decrypts Their Own Pay Slip
const employeeKey = ViewingKeyManager.generateKey('EMPLOYEE', 'G_SARAH...');
const slip = ViewingKeyManager.decryptPayload(batch.entries[0].encryptedPayload, employeeKey.secretSalt);
console.log(`Decrypted Net Pay: $${slip.netPayoutUsdc} USDC (${slip.designation})`);

// 3. Auditor Verifies Tax Compliance Without Exposing Employee Names
const audit = shield.verifyCompliance(batch.batchId, 'G_SARAH...', 6800, batch.entries[0].blindingFactor);
console.log(`Tax Compliance Verified: ${audit.compliant}`);
```

---

## 🦀 Soroban Rust Smart Contract

Located in `contracts/agentcloak_registry/src/lib.rs`:

```bash
cd contracts/agentcloak_registry
cargo test
```

Test Results:
```text
running 1 test
test test::test_cloak_payroll_lifecycle ... ok
test result: ok. 1 passed; 0 failed; 0 ignored; finished in 0.04s
```

---

## 🌐 Interactive Simulator dApp

Explore the live interactive simulator dApp:
**[https://sorobanagents.github.io/agentcloak/](https://sorobanagents.github.io/agentcloak/)**

- Live corporate payroll table with public masking toggle
- 1-Click shielded payroll dispatch to Stellar Soroban
- Selective viewing key decryptor (Employee vs Auditor perspective)
- Protocol metrics (0 wage disparity leaks)

---

## 📄 License

MIT © [SparkySolutions](https://github.com/SorobanAgents)

## Live Soroban Protocol 30 Deployment (Testnet)

- **Contract ID:** `CB4XEWJJH7FO2JMIXEM3BNDIVFXEZTJ5Z3AJRLEBTAXH6V4S3VDWXR6S`
- **Explorer:** https://stellar.expert/explorer/testnet/contract/CB4XEWJJH7FO2JMIXEM3BNDIVFXEZTJ5Z3AJRLEBTAXH6V4S3VDWXR6S
- **SAC Token (Testnet XLM):** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`
- **WASM SHA-256:** `120c58aff3848dfb4ac8894e99d06a8dade7e26c9d4e29f45e04ae2bedcf1ecf` (20.20 KB)

### Verified Live Transactions
- `createBatchTx`: `ff6dd95d99b6c1fcbb4c52260c177e3869667d47292c9e097917563ccc39d4a2`
- `dispatchPaymentTx`: `c15400eb9ceb599f434c898db0e40601a7f28822c311a9f54b45aebca485eb35`
- `verifyComplianceTx`: `c78710fc16aebf659b7a9e447c4eb11a3536bb9483885957a78ffd9be9d22cc9`
