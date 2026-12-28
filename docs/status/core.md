# Core racing: status

**Milestone 1 passed on 2026-12-26.** All twelve numbers were met at Monaco over 200 races (`npm run drama`, main at 6e0bbf7), and Luke said yes. Milestone 2 is running: qualifying here, the broadcast view in `src/race/`.

## Done
- M0 skeleton: Vite, TypeScript, engine v0.6.0, tests, CI, Pages build.
- `rules/street/`: the smallest plug-in that races, on driver ratings alone. `slopes` is on, because Luke wants real hills.
- `src/viewer/`: plain viewer with running order. It races on Monaco, with its scenery and credits (the patch from `docs/requests/tracks.md`). The 12 makes race on the chassis Luke gave them (`data/makes.json`). `src/viewer/standIn.ts` holds 24 drivers and a loop that only the tests use, both to be replaced.

- Energy, the tow, lift and coast, and passes into heavy corners (`docs/street-rules.md`). `npm run drama` measures them on Monaco, which is the test track (Luke). All targets are met at Monaco.
- Leaning needed an engine change, released as v0.6.0: see `docs/street-rules.md`.
- Leaning on a car, contact that breaks six parts, and repairs in the pits that take time (Luke).
- The page has a menu for the track: Monaco, Bern, or Tempelhof in both directions (the patches from `docs/requests/tracks.md`).
- The page shows bent and broken parts on every chassis that has a `-parts.glb` (`docs/requests/cars.md`): all three do.
- Form on the day: each car is a little easier or harder on the battery, so a car from the back half of the grid can win. Measured: 1 in 15 over 1,700 races (115 wins), and only 1 in 27 at Monaco on the reviewer's seeds. Luke first chose about 1 in 10, then said 1 in 15 is fine for now. Before it was 4 in 320. `npm run drama` shows the share, without a target.
- `shared/street.ts`: the types between the lanes (frames' channels, events, live calls, results, qualifying). Each frame now also carries the team's call.
- Qualifying: groups, then a shootout, as sessions the broadcast view can show (`rules/street/qualifying.ts`, exported through `shared/street.ts`). The cars begin each session in the pit lane, line up at the pit exit and are sent out one after the other (Luke's ask, 2026-12-27). The plain viewer runs it without a picture and races on its grid; `?grid=drawn` gives the old stand-in grid.
- Slides (Luke, 2026-12-27, `rules/street/slides.ts`, rules version 13): the angle of a lean matches the hit, a hard one kicks the tail out at once and is sometimes lost into a spin or the wall. A driver's mistake is a caught slide or a run out to the wall, at corners and in qualifying too. Pulling out to pass takes about 0.75 s, or is a quick flick. No engine change.

- Real Formula E pace and battery (Luke, 2026-12-27; `docs/street-rules.md`, Energy): a motor in kilowatts, 350 in qualifying and 300 in the race, air drag, regeneration up to 600 kW, and a battery that is the real one's share for the race distance. A clean qualifying lap at Monaco is about 1:29.5. Luke chose how much the race saves: clean race laps about 4 s off flat out, 120 to 160 s over 30 laps. `npm run drama` has a row for it and takes `--set block.name=value`. Cars ran dry in longer races; solved with the 20-lap races, below.

- Milestone 3, the calls and orders (rules version 15, `docs/street-rules.md`): the attack call costs less, and a driver pays for an attack once told to hold or save, so attacking first no longer runs a car dry; attacking all race empties the battery at 6.1 to 6.5 laps. New: a team's aggression (`calls.aggression`), and the commands `dive` and `swap`; `box` takes null to give the decision back. A race without calls is the same race as on version 14. `npx tsx scripts/calls.ts` measures what calls are worth.
- Rules version 16 (Luke, 2026-12-28): drivers dive on their own, by their aggression; the commands `dive` and `lean` are gone, and `aggression` works during the race.

- Races of 20 laps (Luke, 2026-12-28, rules version 24): what counts near the flag is laps' worth (`forLaps` in `energy.ts`), less damage and fewer leans for each lap, and the plan chart tells smaller differences apart. `npm run drama -- --quick` leaves out the reruns without the push; `scripts/calls.ts` takes `--laps` and `--set`.

## Next
- A car that breaks something in the last laps only loses speed.
- Open for the calls: at Bern both strategies (attack first, or save first) still end one to two places behind holding (`docs/street-rules.md`, Calls from the team). The plan screen and the buttons are the Play lane's.

## Good to know
- Races are 20 laps (Luke, 2026-12-28), set in `config/street.json` (`race.laps`): about 32 minutes at Monaco, 24 at Bern, 22 at Tempelhof. `?laps=8` gives a shorter one. The cars drive at full power and save by lifting and coasting.
- `index.html` is the broadcast view; the plain viewer is `viewer.html`.
- The numbers are tuned on Monaco. At Bern and Tempelhof they pass too.
- The lift is counted from the speed: from the last moment on power to where braking starts, at corners that take 28 m/s or more. `npm run drama` prints it for all corners too.
- The finish is quiet: over a quarter of a race's overtakes, but less than one change of the lead at Monaco.
- Change `version` in `rules/street/index.ts` whenever the same race would come out differently.
- In the browser console, `voltx.goTo(40)` stops the clock and moves on to 40 s, for screenshots, and `voltx.goTo(40, 6)` looks at the seventh car on the grid.
- Luke says the page runs smoothly on a laptop. The cloud machine has no graphics card to measure it.
