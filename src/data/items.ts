import type { Item } from '../types';

/**
 * All possible items that can spawn in chests.
 * Add or remove to change the loot pool.
 */
export const items: Item[] = [
  { id: 'fist',    name: 'Power Glove', icon: '/sprites/items/W_Fist002.png',  type: 'weapon', slot: 'hand' },
  { id: 'gun',     name: 'Pistol',      icon: '/sprites/items/W_Gun003.png',   type: 'weapon', slot: 'hand' },
  { id: 'shuriken',name: 'Shuriken',    icon: '/sprites/items/W_Throw003.png', type: 'weapon', slot: 'hand' },
];

export function pickRandomItem(): Item | null {
  // 30% chance chest is empty
  if (Math.random() < 0.3) return null;
  return items[Math.floor(Math.random() * items.length)];
}
