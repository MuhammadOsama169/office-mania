import type { AvatarCredential } from '../types';

/**
 * Parses VITE_AVATAR_CREDS (a JSON array of { name, phone, code }) from env.
 * These values are still exposed in the client bundle — this just keeps
 * them out of version control. Real auth moves to Convex later.
 */
function parseCreds(): AvatarCredential[] {
  const raw = import.meta.env.VITE_AVATAR_CREDS;
  if (!raw) {
    console.warn('[credentials] VITE_AVATAR_CREDS is not set — no one can log in.');
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('expected array');
    return parsed as AvatarCredential[];
  } catch (err) {
    console.error('[credentials] Failed to parse VITE_AVATAR_CREDS:', err);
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
