# Division of work

## Lanes

Only edit files your lane owns. For anything else, write `docs/requests/<your-lane>.md` and carry on with a stub.

| Lane | Owns | Starts | Model |
|---|---|---|---|
| **Core racing** | repo setup, CI, `rules/street/` (except the two folders below), `config/`, `scripts/drama.ts`, a plain viewer in `src/viewer/` | Now | Opus |
| **Tracks** | `tracks/`, `docs/tracks.md` | Now | Sonnet |
| **Cars and liveries** | `assets/cars/`, `liveries/` | Now (shapes wait for Luke's references) | Sonnet |
| **Broadcast** | `src/race/` | After M1 | Sonnet |
| **Play** | `src/play/` (plan screen, live calls) | After M1 | Opus |
| **Series rules** | `rules/street/series/` (swap, boost, Attack Mode) | After M2 | Opus |
| **Conditions** | `rules/street/conditions/` (yellows, rain, tires) | After M2 | Opus |
| **Teams and season** | `data/`, `src/season/` | After M3 (`data/makes.json` earlier) | Sonnet |
| **Engine** | the engine repo, one thread at a time | When needed | Opus |
| **Review** | nothing, read only | PRs that need it (see `docs/ORGANIZATION.md`) | Opus |
| **Luke** | `CLAUDE.md`, `docs/ORGANIZATION.md`, this file | | |

Core owns `shared/` (types between lanes) and `package.json`; others ask. Each lane also owns its own tests, status file and request file.

## Milestones

Each ends with Luke watching or playing it.

### M0. Skeleton
Vite and TypeScript, engine pinned, typecheck/test/build in CI, Pages build, one test track, 24 placeholder cars running a race in the browser.

### M1. Prove the two new things
The energy peloton and leans on the test track. First job: find out whether leaning needs an engine change.

**Pass = the numbers, then Luke watches and says yes.** Averaged over 200 seeded races, 24 cars. These are untested starting targets; only Luke changes them.

| Measure | Target |
|---|---|
| Overtakes after lap 1 | at least 60 per race |
| Lead changes | at least 5 |
| Cars within 5 s of the leader at half distance | at least 6 |
| Side-to-side contacts | 10 to 70 (Luke, 2026-12-29, for 20 laps; it was 40) |
| Cars put out by contact | 3.5 or fewer (Luke, 2026-12-29, for 20 laps; it was 2) |
| Winner's energy left at the flag | under 3% |
| Cars running out of energy | 5% of the field or fewer |
| Pole sitter wins | 35% of races or fewer |
| Any one energy plan wins | 50% of races or fewer |
| A lean gains the place | 25% to 60% of tries |
| A lean costs the car that tried it | at least 10% of tries |
| Lift and coast | visible: off power 30 m or more before a braking zone |

### M2. Full AI race
Qualifying, proper broadcast view, results.

### M3. Plan and live calls
Manage both cars of a team. **First time Luke plays.**

### M4. First playable version
Attack Mode, car swaps and pit boost switches; full course yellow, then safety car; rain; tire wear. Re-run all drama targets with each on.

### M5. Season
Teams, drivers, market, 12-round calendar, points, garage.

### M6. Motorsport World
VoltX joins `zPanda20/Motorsport-World` as one of its series, with its real names and sponsors. Planned in that project, not this one.

## First threads

1. **Core:** repo skeleton, then the engine leaning check, written up before any workaround.
2. **Tracks:** a test track (2 heavy braking zones, one tight section), then pitch the three invented circuits.
3. **Cars:** the shared hitbox, livery box and template. Sketches wait for Luke's references.

## Still open

- Luke's favorite FE tracks (may replace the three real ones).
- Luke's car references.
- Picking the three invented circuits.
