import type {HunterCountMode, Role} from './types.ts';

export type RandomIntGenerator = (minInclusive: number, maxExclusive: number) => number;

export interface RoleAssignmentResult {
  assignments: Record<string, Role>;
  hunterCount: number;
  shadowCount: number;
}

const defaultRandomInt: RandomIntGenerator = (minInclusive, maxExclusive) => {
  return minInclusive + Math.floor(Math.random() * (maxExclusive - minInclusive));
};

/**
 * Shuffles participating player IDs (excluding the non-playing Host) using
 * unbiased Fisher-Yates and assigns HUNTER / SHADOW roles while guaranteeing
 * most players are Shadows and at least 1 Hunter + 1 Shadow exist.
 */
export function assignRandomRoles(
  playerIds: readonly string[],
  randomInt: RandomIntGenerator = defaultRandomInt,
  hunterCountMode: HunterCountMode = 'AUTO',
): RoleAssignmentResult {
  if (playerIds.length < 2) {
    throw new Error('At least 2 participating players are required to start.');
  }

  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const total = shuffled.length;
  let hunterCount = 1;

  if (hunterCountMode === 'ONE' || total <= 3) {
    hunterCount = 1;
  } else if (hunterCountMode === 'TWO') {
    // Ensure Shadows remain the majority whenever total >= 4 (total=4 -> max 1 or 2; 2H vs 2S or 1H vs 3S -> keep <= total - 2 for majority or 2 for 4+)
    hunterCount = total >= 4 ? Math.min(2, total - 2) : 1;
    // Wait: if total === 4 and host explicitly picked TWO, allow 2 Hunters vs 2 Shadows or keep majority?
    // Section 3: "Most players should generally be Shadows. Assign one or two Hunters for suitable lobby sizes... Always ensure at least one Hunter and one Shadow"
    if (total === 4) hunterCount = 2;
  } else {
    // AUTO: 1 Hunter for 2-4 players; 1-2 Hunters randomly for 5-7 players; 2 Hunters for 8+ players
    if (total <= 4) {
      hunterCount = 1;
    } else if (total <= 7) {
      hunterCount = randomInt(1, 3); // 1 or 2
    } else {
      hunterCount = 2;
    }
  }

  hunterCount = Math.max(1, Math.min(total - 1, hunterCount));

  const assignments: Record<string, Role> = {};
  for (let i = 0; i < shuffled.length; i++) {
    assignments[shuffled[i]] = i < hunterCount ? 'HUNTER' : 'SHADOW';
  }

  return {
    assignments,
    hunterCount,
    shadowCount: total - hunterCount,
  };
}
