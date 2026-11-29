import * as crypto from 'crypto';
import { ViewingKey, ViewingKeyRole } from '../types/index.js';

export class ViewingKeyManager {
  /**
   * Generates a selective disclosure viewing key.
   * If customSalt is omitted, derives a deterministic secret salt from role and owner address.
   */
  public static generateKey(
    role: ViewingKeyRole,
    ownerPublicKey: string,
    allowedRecipientAddress?: string,
    validDays: number = 365,
    customSalt?: string
  ): ViewingKey {
    const keyId = `vkey_${role.toLowerCase()}_${crypto.createHash('sha256').update(ownerPublicKey).digest('hex').slice(0, 8)}`;
    const secretSalt = customSalt || crypto.createHash('sha256').update(`SALT:${role}:${ownerPublicKey}`).digest('hex');
    const expiresAt = Date.now() + validDays * 24 * 60 * 60 * 1000;

    return {
      keyId,
      role,
      ownerPublicKey,
      secretSalt,
      allowedRecipientAddress,
      expiresAt,
    };
  }

  /**
   * Encrypts private payload using viewing key salt.
   */
  public static encryptPayload(data: Record<string, any>, salt: string): string {
    const cipher = crypto.createCipheriv('aes-256-cbc', crypto.scryptSync(salt, 'agentcloak', 32), Buffer.alloc(16, 0));
    let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return encrypted;
  }

  /**
   * Decrypts payload using viewing key salt.
   */
  public static decryptPayload(encryptedHex: string, salt: string): Record<string, any> {
    try {
      const decipher = crypto.createDecipheriv('aes-256-cbc', crypto.scryptSync(salt, 'agentcloak', 32), Buffer.alloc(16, 0));
      let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return JSON.parse(decrypted);
    } catch (e) {
      throw new Error(`Invalid viewing key or corrupted ciphertext.`);
    }
  }
}
