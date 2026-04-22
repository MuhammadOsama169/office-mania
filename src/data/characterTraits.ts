export interface CharacterTraits {
  name: string;
  // Personality bullets shown in the picker's conversation bubble. Kept
  // verbatim from what the user shared — do NOT add fabricated entries.
  traits: string[];
  // Click-to-cycle one-liners used in the scene. Only user-provided strings.
  phrases: string[];
}

export const characterTraits: Record<string, CharacterTraits> = {
  Osama: {
    name: 'Osama',
    traits: [
      'Big man himself',
      'Good listener',
      "I can't write any joke about him guys",
    ],
    phrases: [
      'Absolute cinema',
      "Let's ship it",
      'You. In my office. Now.',
    ],
  },
  'Osama Jr': {
    name: 'Osama Jr',
    traits: [
      'Previously the office quant',
      'Movie and meme enthusiast',
      'Late nighter',
    ],
    phrases: [
      'Hmmm?',
      "Huh... what happened? You laggin'?",
      '(raises eyebrow) You gonna solve this or just stare?',
    ],
  },
  Wael: {
    name: 'Wael',
    traits: [
      'Calm headed',
      'Needs a shot of Turkish, stat',
    ],
    phrases: [
      'Yes? You clicked me.',
      'Okay... do you need a charging wire or something?',
      "Still here? I'm not a power bank, move it.",
    ],
  },
  Hassan: {
    name: 'Hassan',
    traits: [
      'Goated',
      'Loves games and solving stuff',
      'Casually drops a big update',
    ],
    phrases: [
      "Look, we don't have problems here... only challenges.",
      'Aha! Look at that solve! Absolute cinema.',
      'This looks like a lost level from Expedition 33. Anyway let me pull up...',
    ],
  },
  Majed: {
    name: 'Majed',
    traits: [
      'Team player with a sharp eye',
      'The Real One',
    ],
    phrases: [
      'Shawayat mmmm',
    ],
  },
  Alfadl: {
    name: 'Alfadl',
    traits: [
      'Part time Analyst',
      'Late nighter',
    ],
    phrases: [
      "Don't blame the game, blame the player.",
      "I've got Claude running in the background, lemme drive back home now.",
      "So... you want to know what I'm doing this weekend? Probably winning.",
    ],
  },
  Sawsan: {
    name: 'Sawsan',
    traits: [
      'Design specialist',
      'Problem solver',
      'Insert Bahrain related joke here',
    ],
    phrases: [
      "Design system, am I right? It's all about the consistency.",
      "Wait, before you unlock that... let's schedule a meeting.",
      'Catch ya later! ✈️ 🚗 ✈️',
    ],
  },
  Ghalia: {
    name: 'Ghalia',
    traits: [
      'Intern',
      'Intern',
      'Insert fun character trait here',
    ],
    phrases: [
      "It's-a me, Ghaaaalia! I'm here now.",
      'Hmmm... let me cook. Actually, never mind, I\'m hungry.',
      "That's crazy",
    ],
  },
};

export function getPhrase(name: string, index: number): string | null {
  const t = characterTraits[name];
  if (!t || t.phrases.length === 0) return null;
  const i = ((index % t.phrases.length) + t.phrases.length) % t.phrases.length;
  return t.phrases[i];
}

export function phraseCount(name: string): number {
  return characterTraits[name]?.phrases.length ?? 0;
}
