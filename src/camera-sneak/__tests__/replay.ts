import { PLAYER_SPEED, SNEAK_SPEED, STEP, TILE } from '../constants';
import { tick, type Input, type Run } from '../run';

export const advance = (run: Run, input: Input, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) run = tick(run, input, STEP);
  return run;
};

// Each direction moves one tile. Lowercase holds sneak. W waits one running beat.
export const play = (start: Run, keys: string) => [...keys].reduce((run, key) => {
  const dir = key.toUpperCase();
  const sneak = key !== dir;
  const x = Number(dir === 'R') - Number(dir === 'L');
  const y = Number(dir === 'D') - Number(dir === 'U');
  return advance(run, { x, y, sneak }, TILE / (sneak && dir !== 'W' ? SNEAK_SPEED : PLAYER_SPEED));
}, start);
