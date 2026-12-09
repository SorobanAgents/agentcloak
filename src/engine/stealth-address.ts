import * as crypto from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';

export interface StealthMetaAddress {
  scanPublicKeyHex: string;
  spendPublicKeyHex: string;
}

export interface StealthKeyBundle {
  scanPrivateKeyHex: string;
  spendPrivateKeyHex: string;
  metaAddress: StealthMetaAddress;
}

export interface StealthPaymentDestination {
  stealthAddress: string;
  ephemeralPublicKeyHex: string;
  viewTag: string;
}

export class StealthAddressEngine {
  public static generateMetaBundle(): StealthKeyBundle {
    const scanPrivateKeyHex = crypto.randomBytes(32).toString('hex');
    const spendPrivateKeyHex = crypto.randomBytes(32).toString('hex');
    const scanPublicKeyHex = crypto.createHash('sha256').update(`SCAN_PUB:${scanPrivateKeyHex}`).digest('hex');
    const spendPublicKeyHex = crypto.createHash('sha256').update(`SPEND_PUB:${spendPrivateKeyHex}`).digest('hex');
    return { scanPrivateKeyHex, spendPrivateKeyHex, metaAddress: { scanPublicKeyHex, spendPublicKeyHex } };
  }

  public static deriveOneTimeDestination(meta: StealthMetaAddress, ephemeralNonceHex?: string): StealthPaymentDestination {
    const ephemeralSecret = ephemeralNonceHex || crypto.randomBytes(32).toString('hex');
    const sharedSecret = crypto.createHash('sha256').update(`DKSAP:${meta.scanPublicKeyHex}:${ephemeralSecret}`).digest('hex');
    const viewTag = sharedSecret.slice(0, 4);
    const oneTimeSeed = crypto.createHash('sha256').update(`STEALTH_SEED:${meta.spendPublicKeyHex}:${sharedSecret}`).digest();
    const kp = Keypair.fromRawEd25519Seed(oneTimeSeed);
    return { stealthAddress: kp.publicKey(), ephemeralPublicKeyHex: ephemeralSecret, viewTag };
  }

  public static scanDestinations(bundle: StealthKeyBundle, announcements: StealthPaymentDestination[]): StealthPaymentDestination[] {
    const matched: StealthPaymentDestination[] = [];
    for (const ann of announcements) {
      const derived = this.deriveOneTimeDestination(bundle.metaAddress, ann.ephemeralPublicKeyHex);
      if (derived.viewTag === ann.viewTag && derived.stealthAddress === ann.stealthAddress) {
        matched.push(ann);
      }
    }
    return matched;
  }
}
