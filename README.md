# arcade

browser games built with phaser 3. each game lives in its own subdirectory and deploys to its own path on github pages.

## games

- **[camera-sneak](camera-sneak/)** — metal gear solid-style stealth game. dodge sweeping security cameras to reach the exit.
- **[void-marine](void-marine/)** — side-scrolling run-and-gun through alien-infested void stations.

## dev

```
pnpm install
pnpm dev
```

visit `/` for the game index, `/camera-sneak/` or `/void-marine/` for individual games.

choose **Debug Mode** on Void Marine's title screen or open the [combat lab](https://arcade.jamison.dance/void-marine/debug/) to test a weapon, boss or interaction in isolation. press `P` to play or pause, `.` to step one tick and `R` to reset.

## build & deploy

```
pnpm build
```

output goes to `dist/`. pushes to `main` deploy the games and combat lab to [GitHub Pages](https://arcade.jamison.dance/).
