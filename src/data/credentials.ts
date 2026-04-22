import type { AvatarCredential } from '../types';

/**
 * No this file doesnt contain credentials
 *
 * It reads a JSON array of `{ name, phone, code }` from `VITE_AVATAR_CREDS`
 * at build / runtime and exposes a simple phone+code → avatar-name match.
 *
 */
function parseCreds(): AvatarCredential[] {
  const raw = import.meta.env.VITE_AVATAR_CREDS;
  if (!raw) {
    // Not an error — the guest picker works without any credentials at all.
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('expected JSON array');
    return parsed as AvatarCredential[];
  } catch (err) {
    console.warn('[credentials] VITE_AVATAR_CREDS could not be parsed; credential login will be disabled.', err);
    return [];
  }
}

const creds = parseCreds();

/** Find the avatar name matching a given phone+code, or null. */
export function findAvatarByCredentials(phone: string, code: string): string | null {
  const trimPhone = phone.trim();
  const trimCode = code.trim().toLowerCase();
  const hit = creds.find(
    (c) => c.phone === trimPhone && c.code.toLowerCase() === trimCode,
  );
  return hit?.name ?? null;
}
