import type { Avatar } from '../types';

/**
 * All characters in the scene.
 *
 * charIndex: 0 = dark skin male, 4 = light skin male.
 * homeRoomId: which room this character lives in (spawn + AI roaming).
 *
 * Login credentials live in .env.local (VITE_AVATAR_CREDS) and are loaded
 * by src/data/credentials.ts — not committed to source.
 */
/** Every avatar *spawns* in the conference (green zone) on first load — that
 *  behavior is wired up in OfficeScene. `homeRoomId` here is only the AI's
 *  long-term roaming room, so AI bots wander out of the safe zone after their
 *  initial entry, giving a controlled player something to hunt outside. */
export const avatars: Avatar[] = [
  { name: 'Osama',    charIndex: 0, homeRoomId: 'conference' },
  { name: 'Osama Jr', charIndex: 0, cssFilter: 'hue-rotate(340deg) saturate(1.15)', homeRoomId: 'office_a' },
  { name: 'Wael',     charIndex: 4, homeRoomId: 'office_b' },
  { name: 'Hassan',   charIndex: 0, cssFilter: 'hue-rotate(160deg) saturate(1.15)', homeRoomId: 'kitchen' },
  { name: 'Majed',    charIndex: 4, cssFilter: 'hue-rotate(30deg) saturate(1.1)',  homeRoomId: 'office_c' },
  { name: 'Alfadl',   charIndex: 4, cssFilter: 'hue-rotate(180deg) saturate(1.1)', homeRoomId: 'office_d' },
  { name: 'Sawsan',   charIndex: 1, homeRoomId: 'conference' },
  { name: 'Ghalia',   charIndex: 1, homeRoomId: 'kitchen' },
];
