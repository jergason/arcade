# Camera Sneak

A single-screen stealth game built with Phaser 3 and TypeScript. Run `pnpm dev` and visit `/camera-sneak/`. Run `pnpm test src/camera-sneak` to check the simulation and replay every campaign room.

## Play

Reach the green gate. One camera takes about two thirds of a second to catch a running player. Striped overlaps fill exposure three times as fast. Break line of sight to recover. Sneaking shortens the visible camera range and silences footsteps near guards. The dashed outlines show where cameras can see a standing player.

Split Signal, Switchyard, Lockdown and Remix's Watchtower have pulsing laser grids. Touch a solid pink line and you're **BUSTED!**, even while sneaking. Cross the dotted paths while the lasers are off. Gold dashes warn you to clear the lines in the last 0.6 seconds before they switch back on. The footer shows the countdown.

The clock and patrols start with the first move. A ghost clear requires zero sightings. A perfect clear also requires all three gems. Select the room name to revisit unlocked rooms or start Remix. Race best replays a translucent copy of your fastest clear.

The paw meter holds six seconds of sneak. Previewing before the first move is free. Once the clock starts, crouching drains the meter even while standing still. Release sneak to recharge while standing or running. A full refill takes ten seconds and partial refills are usable immediately. At zero the cat stands up. Release and press Shift again to resume. The touch toggle switches off automatically.

- WASD or arrows move. Hold Shift to sneak. Touch uses the stick and a sneak toggle.
- R retries the same pattern. N advances after a win. Enter or Space activates the main result action.
- Esc or P pauses. M toggles sound.

## Remix

The shuffle button starts a new seed. Retry keeps the same layout and timing. Next room advances within that seed. Copy the URL to share the exact room, for example `/camera-sneak/?mix=123&room=1`. The first four rooms of seed 123 demonstrate each choice.

1. **Power Cut**. Slip behind the patrol and step on the blue switch to disable the two marked cameras for 4.5 seconds.
2. **Bypass**. Sneak onto the purple arrows to take the one-way vent. Sprint across the pad to ignore it.
3. **Watchtower**. Time the central cameras and lasers or take the longer route past a guard.
4. **Switchback**. Double back to the left exit. The patrol watches the shortcut across the partition. The outside bend holds a gem.

Each room starts with a timed route that collects all three gems unseen. `remix.ts` builds the walls and cover around the crossings and sets camera phases from the planned arrival times. `quality.ts` seals inaccessible pockets and compares six candidates. It favors genuine detours, overlapping sweeps and a first crossing that requires timing even when crouched. The candidate count is fixed so the same link works on slower devices.

When changing the generator, replay the planned route through `tick` and test shortcuts separately. A connected floor plan alone says little about whether a gap lasts long enough to cross. If the same seed now produces a different room, version the affected Remix keys in `records.ts`.

## Code

- `procgen.ts` contains the six campaign maps. Each mount occupies a solid tile and its phase is specified in reading order.
- `run.ts` advances a run with fixed 120 Hz ticks. `vision.ts` walks exact tile boundaries for sight and samples silhouette corners for rendering.
- `lasers.ts` uses the run clock for both contact and drawing. `pads.ts` draws the emitters, live beams, and warnings.
- `GameScene.ts` drives the simulation, input, pause and retry flow. `render.ts` draws to a Phaser canvas texture in 1024 × 512 world coordinates. `scenery.ts` caches the theater backdrop. `actors.ts` draws the cat, guards and props. `art.ts` shares the cat and gem artwork with the HUD.
- `ui.ts`, `game.css` and `camera-sneak/index.html` handle the HUD and menus. `sound.ts` synthesizes cues with Web Audio.
- `records.ts` saves campaign records and the last 12 completed Remix rooms locally. Rooms that gained lasers keep prior unlocks and start fresh times and ghosts. The fastest line is sampled at 10 Hz for up to three minutes. Longer clears still record the time and achievements.
- `__tests__/run.test.ts` includes timed inputs for a perfect route in every campaign room. `__tests__/remix.test.ts` searches for a mix of running, waiting and sneaking along each planned route, keeping the gem crossing times. It also checks shortcuts and replays.

## Browser playtests

Open `/camera-sneak/?agent` and wait for `window.__agentReady`. The board starts drawn and frozen. In the browser console, for example, run

```js
window.__gameActions.move(1, 0)
await window.__step(2) // two 100 ms steps
window.__gameActions.stop()
console.log(window.__ascii(), window.__gameState)
```

`window.__gameActions` also provides `sneak(boolean)`, `restart()` and `nextLevel()`. Check `window.__gameState.player.sneakSeconds` and `sneakMode` for charge and stance. Use `window.__configure({ stepMs: 200 })` to change step size. `window.__gameState.laser` gives the phase and countdown in laser rooms. `X` marks live lines in the ASCII view. `window.__query` reports current danger. `window.__predictSafe(x, y, ticksAhead)` projects laser cycles, continuing sweeps, sneak depletion and patrols assuming no new noise or input changes. Agent mode does not save records.
