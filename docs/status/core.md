# Core racing: status

## Done
- M0 skeleton: Vite, TypeScript, engine v0.5.0, tests, CI, Pages build.
- `rules/street/`: the smallest plug-in that races, on driver ratings alone. `slopes` is on, because Luke wants real hills.
- `src/viewer/`: plain viewer with running order. It races on Monaco, with its scenery and credits (the patch from `docs/requests/tracks.md`). All three chassis race, four teams on each: `chassisOf` says which one a team has, and a new model in `assets/cars/` is found by itself. `src/viewer/standIn.ts` holds a field of 24 and a loop that only the tests use, both to be replaced.

## Left for M0
- The test track (Tracks lane, see `docs/requests/core.md`). It replaces the loop in the tests.
- 60 frames per second with 24 cars, measured on a laptop. The cloud machine has no graphics card.

## Next
- M1, first job: find out whether leaning needs an engine change, and write it up before any workaround.
- Then the energy peloton and `scripts/drama.ts` (`npm run drama` doesn't exist yet).
- Run-off at Monaco, asked for in `docs/requests/tracks.md`: decide together with leaning, because both are about contact and walls.

## Good to know
- Every number in `config/street.json` is an untuned starting point.
- Change `version` in `rules/street/index.ts` whenever the same race would come out differently.
- In the browser console, `voltx.goTo(40)` stops the clock and moves on to 40 s, for screenshots.
