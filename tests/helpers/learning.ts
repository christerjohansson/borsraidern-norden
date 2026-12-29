/** Testhjälp: den första människans listor (sedan världsversion 7 ligger de på spelaren). */
import type { PlayerLearning, World } from '../../src/engine/types';
import { learningOf, withLearning } from '../../src/engine/humans';

export const L = (w: World, id = 'p'): PlayerLearning => learningOf(w, id);
export const setL = (w: World, patch: Partial<PlayerLearning>, id = 'p'): World => withLearning(w, id, () => patch);
