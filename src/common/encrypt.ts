import crypto from 'node:crypto';

function key(): Buffer {
  const secret = process.env.ENCRYPT_KEY;
  if (!secret) throw new Error('缺少 ENCRYPT_KEY');
  return crypto.createHash('sha256').update(secret).digest();
}

export function encrypt(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((v) => v.toString('base64')).join('.');
}

export function decrypt(value: string): string {
  const [iv, tag, encrypted] = value.split('.').map((v) => Buffer.from(v, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
