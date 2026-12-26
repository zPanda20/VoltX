# Core racing: status

## Done
- M0 skeleton: Vite, TypeScript, engine v0.5.0, tests, CI, Pages build.
- `rules/street/`: the smallest plug-in that races, on driver ratings alone. `slopes` is on, because Luke wants real hills.
- `src/viewer/`: plain viewer with running order. It races on Monaco, with its scenery and credits (the patch from `docs/requests/tracks.md`). The 12 makes race on the chassis Luke gave them (`data/makes.json`). `src/viewer/standIn.ts` holds 24 drivers and a loop that only the tests use, both to be replaced.

- Energy, the tow, lift and coast, and passes into heavy corners (`docs/street-rules.md`). `npm run drama` measures them on Monaco, which is the test track (Luke). All targets are met at Monaco, except three that need the contact rules: the two for the hip check, and cars put out by contact.
- Leaning needed an engine change, released as v0.6.0: see `docs/street-rules.md`.
- The page has a menu for the track: Monaco, or Tempelhof in both directions (the patch from `docs/requests/tracks.md`).

## Next
- Move to engine v0.6.0, then the hip check, contact, broken parts and repairs in the pits (Luke: they take time).
- Run-off at Monaco and Tempelhof, asked for in `docs/requests/tracks.md`: decided together with contact, because both are about walls.
- The live calls and the choice of plan: drivers draw their energy plan at random for now.

## Good to know
- Races are five laps (Luke): 10.3 minutes at Monaco, 7.4 at Tempelhof.
- The numbers are tuned on Monaco. On Tempelhof, untouched, they pass too, except 7.6 cars instead of 8 close at three quarters counterclockwise.
- The lift is counted from the speed: from the last moment on power to where braking starts, at corners that take 28 m/s or more. `npm run drama` prints it for all corners too.
- The finish is quiet: over a quarter of a race's overtakes, but less than one change of the lead at Monaco.
- Change `version` in `rules/street/index.ts` whenever the same race would come out differently.
- In the browser console, `voltx.goTo(40)` stops the clock and moves on to 40 s, for screenshots.
- Luke says the page runs smoothly on a laptop. The cloud machine has no graphics card to measure it.
