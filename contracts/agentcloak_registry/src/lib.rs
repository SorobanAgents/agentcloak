#![no_std]
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Bytes,
    BytesN, Env,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum CloakError {
    BatchNotFound = 1,
    PaymentNotFound = 2,
    InsufficientBatchPool = 3,
    InvalidBatch = 4,
    ComplianceVerificationFailed = 5,
    AlreadyPaid = 6,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayrollBatch {
    pub batch_id: u64,
    pub employer: Address,
    pub token: Address,
    pub total_employees: u32,
    pub remaining_pool_stroops: i128,
    pub paid_employees: u32,
    pub shielded_batch_hash: BytesN<32>,
    pub created_ledger: u32,
    pub completed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShieldedPayment {
    pub batch_id: u64,
    pub recipient: Address,
    /// SHA-256(amount_be_16bytes || blinding_salt_32bytes): binds payout without leaking salary in struct.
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
    Payment(u64, Address),
    Stats,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShieldedDisbursementEvent {
    pub batch_id: u64,
    pub recipient: Address,
    pub shielded_amount_hash: BytesN<32>,
}

fn compute_amount_commitment(env: &Env, amount_stroops: i128, salt: &BytesN<32>) -> BytesN<32> {
    let mut preimage = Bytes::from_slice(env, &amount_stroops.to_be_bytes());
    preimage.append(&Bytes::from_slice(env, &salt.to_array()));
    env.crypto().sha256(&preimage).into()
}

#[contract]
pub struct AgentCloakRegistry;

#[contractimpl]
impl AgentCloakRegistry {
    /// Creates and prefunds a SAC-backed confidential corporate payroll batch.
    pub fn create_batch(
        env: Env,
        employer: Address,
        token: Address,
        total_employees: u32,
        total_deposit_stroops: i128,
        shielded_batch_hash: BytesN<32>,
    ) -> Result<u64, CloakError> {
        employer.require_auth();

        if total_employees == 0 || total_deposit_stroops <= 0 {
            return Err(CloakError::InvalidBatch);
        }

        let token_client = token::Client::new(&env, &token);
        token_client.transfer(&employer, &env.current_contract_address(), &total_deposit_stroops);

        let batch_id: u64 = env
            .storage()
            .persistent()
            .get(&DataKey::TotalBatches)
            .unwrap_or(0u64)
            + 1;

        let batch = PayrollBatch {
            batch_id,
            employer,
            token,
            total_employees,
            remaining_pool_stroops: total_deposit_stroops,
            paid_employees: 0,
            shielded_batch_hash,
            created_ledger: env.ledger().sequence(),
            completed: false,
        };

        env.storage()
            .persistent()
            .set(&DataKey::Batch(batch_id), &batch);
        env.storage()
            .persistent()
            .set(&DataKey::TotalBatches, &batch_id);

        let mut stats = Self::get_cloak_stats(env.clone());
        stats.total_batches += 1;
        stats.active_enterprises += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);

        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Batch(batch_id), 100_000, 200_000);

        Ok(batch_id)
    }

    /// Commits SHA-256(amount || salt) on-chain and dispatches real SAC payout to recipient.
    pub fn dispatch_payment(
        env: Env,
        batch_id: u64,
        recipient: Address,
        amount_stroops: i128,
        blinding_salt: BytesN<32>,
        encrypted_payload_hash: BytesN<32>,
        compliance_attestation: BytesN<32>,
    ) -> Result<ShieldedPayment, CloakError> {
        let mut batch: PayrollBatch = env
            .storage()
            .persistent()
            .get(&DataKey::Batch(batch_id))
            .ok_or(CloakError::BatchNotFound)?;

        batch.employer.require_auth();

        if amount_stroops <= 0 || amount_stroops > batch.remaining_pool_stroops {
            return Err(CloakError::InsufficientBatchPool);
        }
        if env
            .storage()
            .persistent()
            .has(&DataKey::Payment(batch_id, recipient.clone()))
        {
            return Err(CloakError::AlreadyPaid);
        }

        let commitment = compute_amount_commitment(&env, amount_stroops, &blinding_salt);

        batch.remaining_pool_stroops -= amount_stroops;
        batch.paid_employees += 1;
        if batch.paid_employees >= batch.total_employees {
            batch.completed = true;
        }
        env.storage()
            .persistent()
            .set(&DataKey::Batch(batch_id), &batch);

        let token_client = token::Client::new(&env, &batch.token);
        token_client.transfer(&env.current_contract_address(), &recipient, &amount_stroops);

        let payment = ShieldedPayment {
            batch_id,
            recipient: recipient.clone(),
            shielded_amount_hash: commitment.clone(),
            encrypted_payload_hash,
            compliance_attestation,
            settled_ledger: env.ledger().sequence(),
        };

        env.storage()
            .persistent()
            .set(&DataKey::Payment(batch_id, recipient.clone()), &payment);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Payment(batch_id, recipient.clone()), 100_000, 200_000);

        let mut stats = Self::get_cloak_stats(env.clone());
        stats.total_shielded_recipients += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);

        ShieldedDisbursementEvent {
            batch_id,
            recipient,
            shielded_amount_hash: commitment,
        }
        .publish(&env);

        Ok(payment)
    }

    /// Cryptographic Tax/Compliance Audit: verifies SHA-256(declared_amount || salt) against on-chain commitment.
    pub fn verify_compliance_proof(
        env: Env,
        batch_id: u64,
        recipient: Address,
        declared_amount_stroops: i128,
        blinding_salt: BytesN<32>,
    ) -> Result<bool, CloakError> {
        let payment: ShieldedPayment = env
            .storage()
            .persistent()
            .get(&DataKey::Payment(batch_id, recipient))
            .ok_or(CloakError::PaymentNotFound)?;

        let expected = compute_amount_commitment(&env, declared_amount_stroops, &blinding_salt);
        if expected != payment.shielded_amount_hash {
            return Err(CloakError::ComplianceVerificationFailed);
        }

        let mut stats = Self::get_cloak_stats(env.clone());
        stats.compliance_verifications += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);

        Ok(true)
    }

    /// Refunds unspent payroll escrow back to employer.
    pub fn refund_remaining_batch(env: Env, batch_id: u64) -> Result<i128, CloakError> {
        let mut batch: PayrollBatch = env
            .storage()
            .persistent()
            .get(&DataKey::Batch(batch_id))
            .ok_or(CloakError::BatchNotFound)?;

        batch.employer.require_auth();
        let refund = batch.remaining_pool_stroops;
        if refund <= 0 {
            return Err(CloakError::InsufficientBatchPool);
        }

        batch.remaining_pool_stroops = 0;
        batch.completed = true;
        env.storage()
            .persistent()
            .set(&DataKey::Batch(batch_id), &batch);

        let token_client = token::Client::new(&env, &batch.token);
        token_client.transfer(&env.current_contract_address(), &batch.employer, &refund);
        Ok(refund)
    }

    pub fn get_batch(env: Env, batch_id: u64) -> Option<PayrollBatch> {
        env.storage().persistent().get(&DataKey::Batch(batch_id))
    }

    pub fn get_payment(env: Env, batch_id: u64, recipient: Address) -> Option<ShieldedPayment> {
        env.storage()
            .persistent()
            .get(&DataKey::Payment(batch_id, recipient))
    }

    pub fn get_cloak_stats(env: Env) -> CloakStats {
        env.storage()
            .instance()
            .get(&DataKey::Stats)
            .unwrap_or(CloakStats {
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
    use soroban_sdk::{
        testutils::Address as _,
        token::StellarAssetClient,
        Env,
    };

    #[test]
    fn test_sac_funded_cloak_payroll_and_sha256_compliance() {
        let env = Env::default();
        env.mock_all_auths();

        let employer = Address::generate(&env);
        let employee_a = Address::generate(&env);
        let employee_b = Address::generate(&env);

        let sac = env.register_stellar_asset_contract_v2(employer.clone());
        let sac_admin = StellarAssetClient::new(&env, &sac.address());
        let token_client = token::Client::new(&env, &sac.address());
        sac_admin.mint(&employer, &100_000_000);

        let contract_id = env.register(AgentCloakRegistry, ());
        let client = AgentCloakRegistryClient::new(&env, &contract_id);

        let batch_hash = BytesN::from_array(&env, &[1u8; 32]);
        let batch_id = client.create_batch(&employer, &sac.address(), &2u32, &80_000_000, &batch_hash);
        assert_eq!(token_client.balance(&contract_id), 80_000_000);

        let salt_a = BytesN::from_array(&env, &[11u8; 32]);
        let salt_b = BytesN::from_array(&env, &[22u8; 32]);
        let cipher_hash = BytesN::from_array(&env, &[3u8; 32]);
        let compliance = BytesN::from_array(&env, &[4u8; 32]);

        client.dispatch_payment(&batch_id, &employee_a, &50_000_000, &salt_a, &cipher_hash, &compliance);
        client.dispatch_payment(&batch_id, &employee_b, &25_000_000, &salt_b, &cipher_hash, &compliance);

        assert_eq!(token_client.balance(&employee_a), 50_000_000);
        assert_eq!(token_client.balance(&employee_b), 25_000_000);
        assert_eq!(token_client.balance(&contract_id), 5_000_000);

        assert!(client.verify_compliance_proof(&batch_id, &employee_a, &50_000_000, &salt_a));

        let refunded = client.refund_remaining_batch(&batch_id);
        assert_eq!(refunded, 5_000_000);
        assert_eq!(token_client.balance(&employer), 25_000_000);
    }

    #[test]
    #[should_panic(expected = "Error(Contract, #5)")]
    fn test_tampered_salary_fails_sha256_compliance() {
        let env = Env::default();
        env.mock_all_auths();

        let employer = Address::generate(&env);
        let employee = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(employer.clone());
        StellarAssetClient::new(&env, &sac.address()).mint(&employer, &50_000_000);

        let contract_id = env.register(AgentCloakRegistry, ());
        let client = AgentCloakRegistryClient::new(&env, &contract_id);

        let batch_id = client.create_batch(
            &employer,
            &sac.address(),
            &1u32,
            &50_000_000,
            &BytesN::from_array(&env, &[1u8; 32]),
        );
        let salt = BytesN::from_array(&env, &[9u8; 32]);
        client.dispatch_payment(
            &batch_id,
            &employee,
            &50_000_000,
            &salt,
            &BytesN::from_array(&env, &[2u8; 32]),
            &BytesN::from_array(&env, &[3u8; 32]),
        );

        client.verify_compliance_proof(&batch_id, &employee, &10_000_000, &salt);
    }
}
