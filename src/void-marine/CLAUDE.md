# Void Marine

Pixel-art run-and-gun built with Phaser 3 and TypeScript. Run `pnpm dev` and visit `/void-marine/`.

## Controls

- Move with A/D or Left/Right. Jump with W or Up. Hold for height and press again for a double jump after collecting the upgrade.
- Hold Space to shoot. Weapon pickups include timed Triple Shot, fuel-limited Flamethrower, and single-shot explosive Missile Launcher. Shift or X dashes through enemies and projectiles. Defeating an enemy with a dash immediately recharges it. If eaten by an alien plant in Xeno Jungle, mash Jump, Dash, Shoot, or Left/Right to break free.
- Escape or P pauses. M toggles audio. F toggles fullscreen. V or the FX button toggles screen shake and flashes, which start disabled if the system requests reduced motion. Use Enter to start, resume, continue, or play again. R also works on end screens.
- On touchscreens, slide between the arrows to reverse while holding Fire. The game pauses on focus loss.
- In THE MINES of DEATH!!!!!!, press E or tap Lamp to raise or lower the lamp. Raising it leaves one hand free for a slow pistol. Lower it to use the main weapon again. Ammo and Triple Shot time stay in reserve.
- In development builds only, press 1 through 5 on the title screen to practice a sector. B jumps to the current sector's boss. Practice runs don't update the local high score.

## Combat lab

Choose **Debug Mode** on the title screen or open `/void-marine/debug/` locally or on the published site. Pick a room, boss or mini-boss and a starting weapon. Changing setup resets to tick zero. Move, fire or press P to start. P pauses, period steps one 60 Hz tick with the current input, and R resets. Use **Give pickup** to switch weapons mid-fight without resetting timers or spent fuel.

For example, open `/void-marine/debug/?scene=mech&weapon=flamethrower&hp=half`. Fire briefly, give yourself a missile and fire again. The rifle should stay stowed, the remaining fuel should return and the boss should drop from 18 HP to 9. **Copy setup link** shares the starting conditions only.

The lab uses the same `Run.step`, input and renderer as the game. Its standalone HTML page skips campaign progression and score saving. Add focused rooms in `debug/scenarios.ts`. The lab automatically lists each boss and mini-boss once from `LEVELS`, using the first sector where it appears. Try `?scene=titan`, `?scene=driller` or `?scene=sentry&hp=half`. Use the same `createScenario` factory in `__tests__/scenarios.test.ts` to turn a manual reproduction into a regression test.

## Architecture

- `main.ts` boots Phaser in Canvas mode. `TitleScene.ts` and `GameScene.ts` own scene transitions. The HTML entry point, `game.css`, `ui.ts`, and `touch.ts` provide the frame, buttons and input.
- `run.ts` owns a sector's simulation. Call `Run.step(input)` once per fixed 60 Hz tick. Movement, collisions, timers and enemy patterns use game time. Input edges are consumed once. Only progress carries between sectors.
- `levelgen.ts` assembles randomized sections, safe checkpoints, pickups, fragile ripple-shatter platforms, and a boss arena from the themes in `levels.ts`. It accepts an optional random source for tests. Tile coordinates use grid units. Actors use pixel centers.
- `boss.ts` controls all seven boss patterns. Void Station picks one of three bosses. Lava Depths has rising lava and the Magma Wyrm. Ice Citadel has slippery footing and falling icicles that chill on hit. Platforms provide cover until the Cryo Overlord arena, where breakable ice walls appear. Xeno Jungle has burrowed carnivorous alien plants that erupt to swallow the player (mash to break out) and ends with the Venom Maw boss.
- `render.ts` draws the world, HUD and overlays. `pixels.ts`, `scenery.ts`, `portrait.ts` and `textures.ts` generate art and lettering locally. The screen texture is reused across scenes.
- `mine.ts` draws the minehead and caves. Its darkness mask fades in over three descending shelves. The Driller charges along the floor and the Sentry fires a fan of plasma. Both use regular enemy combat and leave the sector running when defeated. The Geode Titan guards the final chamber. `titan.ts` draws its slamming fists and crystal wave. Jump the bright leading edge and land on the spent shards.
- `sfx.ts` synthesizes sound effects and the backing track using Web Audio.

## Verification

Run right and press left before releasing right. The marine should reverse immediately. Dash through the first grunt and tap dash again just before the trail ends. The newest dash or fire press waits up to `feel.dashBufferMs` or `feel.fireBufferMs` in `constants.ts`. Shorten the window if an action feels late, or lengthen it if quick taps get lost.

In Xeno Jungle, plants rise only when the marine is within four tiles of their roots. Back away or jump outside that radius and the plant should retreat, even mid-rise.

Run `pnpm test` for movement, combat, death, terrain and boss regressions. Run `pnpm build` for the production bundle. Browser checks should include keyboard and touch input, focus loss, pause, scene transitions, and replay.
