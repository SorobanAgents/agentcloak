export type ViewingKeyRole = 'EMPLOYER' | 'EMPLOYEE' | 'AUDITOR';

export interface ViewingKey {
  keyId: string;
  role: ViewingKeyRole;
  ownerPublicKey: string;
  secretSalt: string;
  allowedRecipientAddress?: string;
  expiresAt: number;
}

export interface ShieldedSalaryEntry {
  employeePublicKey: string;
  designation: string;
  grossSalaryUsdc: number;
  taxDeductionUsdc: number;
  netPayoutUsdc: number;
  blindingFactor: string;
  commitmentHash: string;
  encryptedPayload: string;
  complianceAttestation: string;
}

export interface PayrollBatchManifest {
  batchId: number;
  employerPublicKey: string;
  totalEmployees: number;
  totalShieldedVolumeUsdc: number;
  batchCommitmentHash: string;
  entries: ShieldedSalaryEntry[];
  status: 'PREPARED' | 'SETTLED' | 'AUDITED';
  createdAt: string;
}

export interface AuditVerificationResult {
  compliant: boolean;
  batchId: number;
  employeePublicKey: string;
  declaredAmountUsdc: number;
  commitmentVerified: boolean;
  timestamp: string;
}

export interface CloakProtocolStats {
  totalBatches: number;
  totalShieldedEmployees: number;
  totalShieldedVolumeUsdc: number;
  zeroLeakageGuarantee: boolean;
  settlementLatencySeconds: number;
}
