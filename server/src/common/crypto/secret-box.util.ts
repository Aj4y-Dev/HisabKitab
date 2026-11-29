import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/**
 * Symmetric encrypt/decrypt for small secrets at rest (currently: each
 * admin's TOTP seed). AES-256-GCM — authenticated, so tampering with the
 * stored ciphertext is detected on decrypt, not silently accepted.
 *
 * Key comes from ADMIN_MFA_ENCRYPTION_KEY (32 bytes, hex-encoded — 64 hex
 * chars). Output format: "<ivHex>:<authTagHex>:<ciphertextHex>", stored
 * as one string column.
 */
function getKey(): Buffer {
  const hex = process.env.ADMIN_MFA_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error(
      'ADMIN_MFA_ENCRYPTION_KEY must be set to a 64-character hex string (32 bytes).',
    );
  }
  return Buffer.from(hex, 'hex');
}

export function encryptSecret(plaintext: string): string {
  const key = getKey();
  const iv = randomBytes(12); // GCM standard IV size
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext.toString('hex')}`;
}

export function decryptSecret(stored: string): string {
  const [ivHex, tagHex, dataHex] = stored.split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Malformed encrypted secret');
  }
  const key = getKey();
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}
