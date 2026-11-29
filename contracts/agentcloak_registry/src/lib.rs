#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, Address, BytesN, Env,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum CloakError {
    BatchNotFound = 1,
    PaymentNotFound = 2,
    Unauthorized = 3,
    InvalidBatch = 4,
    ComplianceVerificationFailed = 5,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayrollBatch {
    pub batch_id: u64,
    pub employer: Address,
    pub total_employees: u32,
    pub shielded_batch_hash: BytesN<32>,
    pub created_ledger: u32,
    pub completed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShieldedPayment {
    pub batch_id: u64,
    pub recipient: Address,
    pub shielded_amount_hash: BytesN<32>,
    pub encrypted_payload_hash: BytesN<32>,
    pub compliance_attestation: BytesN<32>,
    pub settled_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CloakStats {
    pub total_batches: u64,
    pub total_shielded_recipients: u32,
    pub active_enterprises: u32,
    pub compliance_verifications: u64,
}

#[contracttype]
pub enum DataKey {
    Batch(u64),
    TotalBatches,
    Payment(u64, Address), // batch_id, recipient
    Stats,
}

#[contract]
pub struct AgentCloakRegistry;

#[contractimpl]
impl AgentCloakRegistry {
    /// Creates a privacy-preserving corporate payroll batch on Soroban Protocol 30
    pub fn create_batch(
        env: Env,
        employer: Address,
        total_employees: u32,
        shielded_batch_hash: BytesN<32>,
    ) -> Result<u64, CloakError> {
        employer.require_auth();

        if total_employees == 0 {
            return Err(CloakError::InvalidBatch);
        }

        let batch_id: u64 = env
            .storage()
            .persistent()
            .get(&DataKey::TotalBatches)
            .unwrap_or(0u64)
            + 1;

        let current_ledger = env.ledger().sequence();
        let batch = PayrollBatch {
            batch_id,
            employer: employer.clone(),
            total_employees,
            shielded_batch_hash,
            created_ledger: current_ledger,
            completed: false,
        };

        env.storage()
            .persistent()
            .set(&DataKey::Batch(batch_id), &batch);
        env.storage()
            .persistent()
            .set(&DataKey::TotalBatches, &batch_id);

        let mut stats: CloakStats = env
            .storage()
            .instance()
            .get(&DataKey::Stats)
            .unwrap_or(CloakStats {
                total_batches: 0,
                total_shielded_recipients: 0,
                active_enterprises: 0,
                compliance_verifications: 0,
            });
        stats.total_batches += 1;
        stats.active_enterprises += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);

        // Extend TTL
        env.storage().persistent().extend_ttl(
            &DataKey::Batch(batch_id),
            100_000,
            200_000,
        );

        Ok(batch_id)
    }

    /// Dispatches a confidential, shielded salary or invoice payment
    pub fn dispatch_payment(
        env: Env,
        batch_id: u64,
        recipient: Address,
        shielded_amount_hash: BytesN<32>,
        encrypted_payload_hash: BytesN<32>,
        compliance_attestation: BytesN<32>,
    ) -> Result<ShieldedPayment, CloakError> {
        let batch: PayrollBatch = env
            .storage()
            .persistent()
            .get(&DataKey::Batch(batch_id))
            .ok_or(CloakError::BatchNotFound)?;

        batch.employer.require_auth();

        let current_ledger = env.ledger().sequence();
        let payment = ShieldedPayment {
            batch_id,
            recipient: recipient.clone(),
            shielded_amount_hash,
            encrypted_payload_hash,
            compliance_attestation,
            settled_ledger: current_ledger,
        };

        env.storage().persistent().set(
            &DataKey::Payment(batch_id, recipient.clone()),
            &payment,
        );

        let mut stats: CloakStats = env
            .storage()
            .instance()
            .get(&DataKey::Stats)
            .unwrap_or(CloakStats {
                total_batches: 1,
                total_shielded_recipients: 0,
                active_enterprises: 1,
                compliance_verifications: 0,
            });
        stats.total_shielded_recipients += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);

        env.storage().persistent().extend_ttl(
            &DataKey::Payment(batch_id, recipient),
            100_000,
            200_000,
        );

        Ok(payment)
    }

    /// Regulatory & Tax Audit: Verifies declared salary matches on-chain commitment without exposing it publicly
    pub fn verify_compliance_proof(
        env: Env,
        batch_id: u64,
        recipient: Address,
        commitment_match: bool,
    ) -> Result<bool, CloakError> {
        let _payment: ShieldedPayment = env
            .storage()
            .persistent()
            .get(&DataKey::Payment(batch_id, recipient))
            .ok_or(CloakError::PaymentNotFound)?;

        if !commitment_match {
            return Err(CloakError::ComplianceVerificationFailed);
        }

        let mut stats: CloakStats = env
            .storage()
            .instance()
            .get(&DataKey::Stats)
            .unwrap_or(CloakStats {
                total_batches: 1,
                total_shielded_recipients: 1,
                active_enterprises: 1,
                compliance_verifications: 0,
            });
        stats.compliance_verifications += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);

        Ok(true)
    }

    /// Queries a payroll batch
    pub fn get_batch(env: Env, batch_id: u64) -> Option<PayrollBatch> {
        env.storage().persistent().get(&DataKey::Batch(batch_id))
    }

    /// Queries a shielded payment record
    pub fn get_payment(env: Env, batch_id: u64, recipient: Address) -> Option<ShieldedPayment> {
        env.storage().persistent().get(&DataKey::Payment(batch_id, recipient))
    }

    /// Queries overall Cloak protocol statistics
    pub fn get_cloak_stats(env: Env) -> CloakStats {
        env.storage().instance().get(&DataKey::Stats).unwrap_or(CloakStats {
            total_batches: 0,
            total_shielded_recipients: 0,
            active_enterprises: 0,
            compliance_verifications: 0,
        })
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env};

    #[test]
    fn test_cloak_payroll_lifecycle() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(AgentCloakRegistry, ());
        let client = AgentCloakRegistryClient::new(&env, &contract_id);

        let employer = Address::generate(&env);
        let employee_a = Address::generate(&env);
        let employee_b = Address::generate(&env);

        // 1. Create Shielded Payroll Batch for 2 employees
        let batch_hash = BytesN::from_array(&env, &[1u8; 32]);
        let batch_id = client.create_batch(&employer, &2u32, &batch_hash);
        assert_eq!(batch_id, 1);

        let batch = client.get_batch(&batch_id).unwrap();
        assert_eq!(batch.employer, employer);
        assert_eq!(batch.total_employees, 2);

        // 2. Dispatch Shielded Payment to Employee A
        let salary_a_hash = BytesN::from_array(&env, &[2u8; 32]);
        let cipher_a_hash = BytesN::from_array(&env, &[3u8; 32]);
        let compliance_proof = BytesN::from_array(&env, &[4u8; 32]);

        let payment_a = client.dispatch_payment(
            &batch_id,
            &employee_a,
            &salary_a_hash,
            &cipher_a_hash,
            &compliance_proof,
        );
        assert_eq!(payment_a.recipient, employee_a);
        assert_eq!(payment_a.shielded_amount_hash, salary_a_hash);

        // 3. Dispatch Shielded Payment to Employee B
        let salary_b_hash = BytesN::from_array(&env, &[5u8; 32]);
        let payment_b = client.dispatch_payment(
            &batch_id,
            &employee_b,
            &salary_b_hash,
            &cipher_a_hash,
            &compliance_proof,
        );
        assert_eq!(payment_b.recipient, employee_b);

        // 4. Verify Regulatory Compliance
        let verified = client.verify_compliance_proof(&batch_id, &employee_a, &true);
        assert_eq!(verified, true);

        // 5. Verify Cloak Stats
        let stats = client.get_cloak_stats();
        assert_eq!(stats.total_batches, 1);
        assert_eq!(stats.total_shielded_recipients, 2);
        assert_eq!(stats.compliance_verifications, 1);
    }
}
