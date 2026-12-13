# Camera Sneak

A single-screen stealth game built with Phaser 3 and TypeScript. Run `pnpm dev` and visit `/camera-sneak/`. Run `pnpm test src/camera-sneak` to check the simulation and replay every campaign room.

## Play

Reach the green gate. One beam takes about two thirds of a second to catch a running player. Striped overlaps fill exposure three times as fast. Break line of sight to recover. Sneaking shortens the visible camera range and silences footsteps near guards. The dashed outlines show where cameras can see a standing player.

The clock and patrols start with the first move. A ghost clear requires zero sightings. A perfect clear also requires all three gems. Select the room name to revisit unlocked rooms or start Remix. Race best replays a translucent copy of your fastest clear.

- WASD or arrows move. Hold Shift to sneak. Touch uses the stick and a sneak toggle.
- R retries the same pattern. N advances after a win. Enter or Space activates the main result action.
- Esc or P pauses. M toggles sound.

## Code

- `procgen.ts` contains the six campaign maps. Each mount occupies a solid tile and its phase is specified in reading order. Remix uses a seed and room number to select a map, mirror it vertically and vary sweep periods and phases.
- `run.ts` advances a run with fixed 120 Hz ticks. `vision.ts` walks exact tile boundaries for sight and samples silhouette corners for rendering.
- `GameScene.ts` drives the simulation, input, pause and retry flow. `render.ts` draws to a Phaser canvas texture. `scenery.ts` caches the room background. `art.ts` has the pixel drawing helpers.
- `ui.ts`, `game.css` and `camera-sneak/index.html` handle the HUD and menus. `sound.ts` synthesizes cues with Web Audio.
- `records.ts` keeps session records and tries to persist them in local storage. The fastest line is sampled at 10 Hz for up to three minutes. Longer clears still record the time and achievements.
- `__tests__/run.test.ts` includes timed inputs for a perfect route in every room. Recheck these if changing geometry, movement or timings.

## Browser playtests

Open `/camera-sneak/?agent` and wait for `window.__agentReady`. The board starts drawn and frozen. In the browser console, for example, run

```js
window.__gameActions.move(1, 0)
await window.__step(2) // two 100 ms steps
window.__gameActions.stop()
console.log(window.__ascii(), window.__gameState)
```

`window.__gameActions` also provides `sneak(boolean)`, `restart()` and `nextLevel()`. Use `window.__configure({ stepMs: 200 })` to change step size. `window.__query` reports current visibility. `window.__predictSafe(x, y, ticksAhead)` projects continuing sweeps and patrols assuming no new noise or change in stance. Agent mode does not save records.
