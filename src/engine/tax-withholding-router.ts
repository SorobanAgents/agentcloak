import * as crypto from 'node:crypto';

export interface JurisdictionTaxRule {
  jurisdictionCode: string;
  taxAuthorityVault: string;
  withholdingRateBps: number;
}

export interface TaxSplitInstruction {
  employeePublicKey: string;
  jurisdictionCode: string;
  grossSalaryUsdc: number;
  withheldTaxUsdc: number;
  netEmployeeUsdc: number;
  taxAuthorityVault: string;
  auditReceiptHash: string;
}

export class TaxWithholdingRouter {
  private rules: Map<string, JurisdictionTaxRule> = new Map();

  public registerRule(rule: JurisdictionTaxRule): void {
    if (rule.withholdingRateBps < 0 || rule.withholdingRateBps > 6000) {
      throw new Error(`Invalid withholdingRateBps: ${rule.withholdingRateBps}`);
    }
    this.rules.set(rule.jurisdictionCode.toUpperCase(), rule);
  }

  public computeAtomicSplitBatch(
    entries: Array<{ employeePublicKey: string; jurisdictionCode: string; grossSalaryUsdc: number }>
  ): { instructions: TaxSplitInstruction[]; totalTaxUsdc: number; totalNetUsdc: number; batchAuditHash: string } {
    const instructions: TaxSplitInstruction[] = [];
    let totalTaxUsdc = 0;
    let totalNetUsdc = 0;
    for (const item of entries) {
      const rule = this.rules.get(item.jurisdictionCode.toUpperCase());
      if (!rule) throw new Error(`No tax withholding rule registered for jurisdiction ${item.jurisdictionCode}`);
      const withheldTaxUsdc = Number(((item.grossSalaryUsdc * rule.withholdingRateBps) / 10000).toFixed(2));
      const netEmployeeUsdc = Number((item.grossSalaryUsdc - withheldTaxUsdc).toFixed(2));
      const auditReceiptHash = crypto
        .createHash('sha256')
        .update(`TAX_SPLIT:${item.employeePublicKey}:${rule.jurisdictionCode}:${item.grossSalaryUsdc}:${withheldTaxUsdc}:${rule.taxAuthorityVault}`)
        .digest('hex');
      totalTaxUsdc = Number((totalTaxUsdc + withheldTaxUsdc).toFixed(2));
      totalNetUsdc = Number((totalNetUsdc + netEmployeeUsdc).toFixed(2));
      instructions.push({
        employeePublicKey: item.employeePublicKey,
        jurisdictionCode: rule.jurisdictionCode,
        grossSalaryUsdc: item.grossSalaryUsdc,
        withheldTaxUsdc,
        netEmployeeUsdc,
        taxAuthorityVault: rule.taxAuthorityVault,
        auditReceiptHash,
      });
    }
    const batchAuditHash = crypto.createHash('sha256').update(instructions.map((i) => i.auditReceiptHash).join(':')).digest('hex');
    return { instructions, totalTaxUsdc, totalNetUsdc, batchAuditHash };
  }
}
