# Series rules: status

Attack Mode, pit boost and car swaps, in `rules/street/series/`. Milestone 4.

## Done
- The three rules, each a switch in the setup's `series`, all off by default. How they work and what each number does: `docs/street-rules.md`, Series rules.
- With all of them off a race is exactly the race without them (a test, and the checksums of races at Monaco and Bern).
- The types for the pages are in `shared/street.ts`: `StreetSetup`, `SeriesSwitches`, the calls `attackMode` and `stop`, the command `attack-mode`, the events, and `attackMode` and `crossing` in `unpackDoing`.
- `npm run drama -- --series attackMode` measures a race with a switch on; join two with `+`. `--set` takes numbers inside a block too: `--set series.stop.middle=1`.

## Next
- The screens: switches when a race is picked, both plans, the live button, marks on the strategy chart, the zone on the road, a sign in the tower.
- `rules/street/forecast.ts` knows the compulsory stop (`planOf`, and the last argument of `forecast`). It leaves out what Attack Mode takes: the driver lifts more to make up for it.

## Good to know
- `car.lap` counts from 1 during the race.
- `race.state.energy.battery` is the battery a car starts with once a stop is on. For planning, `tankOf` in `stops.ts` says what is left, how far it has to go and what that takes.
- A yellow flag can forbid Attack Mode in `allowed` (`attackMode.ts`).
