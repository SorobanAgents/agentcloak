import * as crypto from 'node:crypto';
import { PayrollBatchManifest, ViewingKey } from '../types/index.js';

export interface TaxReportSummary {
  formType: '1099-NEC' | 'W-2';
  taxYear: number;
  auditorKeyId: string;
  batchId: number;
  employeeCount: number;
  totalGrossUsdc: number;
  totalTaxWithheldUsdc: number;
  totalNetPayoutUsdc: number;
  allCommitmentsValid: boolean;
  csvContent: string;
}

export class AuditorTaxReportGenerator {
  public static generate(
    batch: PayrollBatchManifest,
    auditorKey: ViewingKey,
    formType: '1099-NEC' | 'W-2' = '1099-NEC',
    taxYear: number = 2026
  ): TaxReportSummary {
    if (auditorKey.role !== 'AUDITOR') {
      throw new Error(`Viewing key ${auditorKey.keyId} does not have AUDITOR role.`);
    }
    if (auditorKey.expiresAt <= Date.now()) {
      throw new Error(`Auditor viewing key ${auditorKey.keyId} has expired.`);
    }

    let totalGrossUsdc = 0;
    let totalTaxWithheldUsdc = 0;
    let totalNetPayoutUsdc = 0;
    let allCommitmentsValid = true;

    const rows = ['form_type,tax_year,batch_id,employee_public_key,designation,gross_usdc,tax_withheld_usdc,net_usdc,commitment_verified'];
    for (const e of batch.entries) {
      const expected = crypto.createHash('sha256').update(`${e.netPayoutUsdc}:${e.blindingFactor}:${e.employeePublicKey}`).digest('hex');
      const ok = expected === e.commitmentHash;
      if (!ok) allCommitmentsValid = false;
      totalGrossUsdc += e.grossSalaryUsdc;
      totalTaxWithheldUsdc += e.taxDeductionUsdc;
      totalNetPayoutUsdc += e.netPayoutUsdc;
      rows.push(`${formType},${taxYear},${batch.batchId},${e.employeePublicKey},"${e.designation}",${e.grossSalaryUsdc},${e.taxDeductionUsdc},${e.netPayoutUsdc},${ok}`);
    }

    return {
      formType,
      taxYear,
      auditorKeyId: auditorKey.keyId,
      batchId: batch.batchId,
      employeeCount: batch.entries.length,
      totalGrossUsdc,
      totalTaxWithheldUsdc,
      totalNetPayoutUsdc,
      allCommitmentsValid,
      csvContent: rows.join('\n') + '\n',
    };
  }
}
