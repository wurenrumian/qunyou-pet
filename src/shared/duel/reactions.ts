import { DUEL_MOVES, moveTotalFramesForAction } from './moves';
import {
  DUEL_AURA_FRAMES,
  DUEL_EVADE_TOTAL_FRAMES,
  type DuelAction,
  type DuelFighter,
  type DuelMoveDef,
} from './types';

/** 从当前结算点到下次可出招，独立于各招自身的 CD。动作末帧仍锁定。 */
export function recoveryFrames(action: DuelAction): number {
  switch (action.kind) {
    case 'idle':
    case 'guard':
    case 'guardPrep':
      return 0;
    case 'attack':
      return moveTotalFramesForAction(DUEL_MOVES[action.move], action) - action.frame + 1;
    case 'evade':
      return DUEL_EVADE_TOTAL_FRAMES - action.frame + 1;
    case 'barrier':
      return action.duration - action.frame;
    default:
      return action.frames;
  }
}

/** 普通多段只控制当前一拍，保留闪避空隙。虚式是明确的连续控制例外。 */
export function hitStun(move: DuelMoveDef, remaining: number, final: boolean, linger: boolean): number {
  switch (move.id) {
    case 'lp:herd': return final ? 10 : 5;
    case 'lp:candle': return linger ? 4 : 8;
    case 'lp:fire': return final ? 14 : 10;
    case 'lp:squeal': return final ? 12 : 9;
    case 'lp:laser': return final ? 12 : 6;
    case 'lp:firework': return 10;
    case 'lp:meepo': return final ? 14 : 7;
    case 'lp:railgun': return 8;
    default: return remaining + (typeof move.hit === 'number' ? move.hit : 0);
  }
}

function setAdvantage(fighter: DuelFighter, frames: number | null, show: boolean): void {
  fighter.lastAdvantage = frames;
  fighter.auraAdvantage = show ? frames ?? 0 : 0;
  fighter.aura = !show || !frames ? 'none' : frames > 0 ? 'plus' : 'minus';
  fighter.auraFrames = fighter.aura === 'none' ? 0 : DUEL_AURA_FRAMES;
}

/** 帧条保留当次接触快照；未完成的多段不反复闪光环。 */
export function recordAdvantage(attacker: DuelFighter, defender: DuelFighter, show = true): number {
  const delta = recoveryFrames(defender.action) - recoveryFrames(attacker.action);
  setAdvantage(attacker, delta, show);
  setAdvantage(defender, -delta, show);
  return delta;
}

export function clearAdvantage(a: DuelFighter, b: DuelFighter): void {
  setAdvantage(a, null, false);
  setAdvantage(b, null, false);
}
