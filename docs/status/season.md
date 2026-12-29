# Teams and season: status

Milestone 5. `src/season/`, `data/drivers.json`, `data/season.json`, `data/market.json`.

## Done
- **24 fictional drivers** with a name, code, country, age and ratings, and who drives which seat (`data/drivers.json`). A number belongs to the seat. Single races use them too. Their ratings are the same numbers the race rules were tuned with, dealt out anew, and a test holds that: change them only together with `npm run drama`.
- **Calendar and points** (`data/season.json`): twelve rounds, six double-headers. 25-18-15-12-10-8-6-4-2-1, 3 for pole, 1 for the fastest lap if that driver is in the top ten.
- **The season** (`src/season/season.ts`): results by driver id, from which both tables are worked out. Equal points go to the better places. It lives in the browser's `localStorage` (`voltx-season`), and a round counts once, also with two tabs open.
- **Screens** (`src/season/screens.ts`): calendar with winners, drivers, teams, the result of any round. The next round starts with qualifying, straight at the race, or gives only its result (no picture; the player's drivers then make their own plans). The first page has the way in.
- `?season=home` is that screen. A race's address names its season and round (`?season=race&of=<seed>&round=3`), so an old one or a reload opens the season's screen instead of a later round. Add `&laps=3` to it for a quick check.
- `npx tsx scripts/season.ts --seeds 2` runs whole seasons on every core. `--winters 10` runs the season after ten winters.
- **The off-season** (`src/season/market.ts`, `winterScreen.ts`): when the last round is done, contracts end and drivers move, with the deals of `race-manager-3d-engine/market`. The player talks to their own drivers first, then has four rounds to sign free agents, or lets the team decide. A spectator goes straight to the next season. The transfers open with the new season.
- **Careers** (`src/season/careers.ts`): everyone gets a year older. The young get faster, the old slower, some retire, and newcomers with made-up names take their places, so there are always 34 drivers, ten of them without a seat.
- `npx tsx scripts/market.ts` plays 40 careers of 20 seasons with made-up results, in about ten seconds, and shows how the market behaves.
- **The garage** (`garage.html`, `src/garage/`): every team's two cars in 3D, to turn and look at, one or both. The 12 teams on the grid, and the six makes that wait (`garageOnly` in `data/makes.json`, `GARAGE_ONLY` in `data/makes.ts`; `MAKES` stays the grid of single races). From the season's screen it shows that season's grid. Reached from the first page and the season's screen. It saves nothing. `garage.html#ashcombe/51` is one car.
- **Makers and chassis** (`src/season/grid.ts`, `gridScreen.ts`; Luke asked for both): until the first round of a season is done, a make from the garage can take over a team's place, and the player can pick the chassis of their own team. `season.teams` and `season.chassis` hold it, and `chassisOf(season, team)` is the body a team races with. `season.movedFrom` is the player's maker in the winter before, so that the transfers still know who left.

## Chosen by Claude, for Luke to overrule
- The six circuits: Hong Kong, Marrakesh, Monaco, Bern, Berlin (its second race clockwise) and Seoul. The three invented ones are not built, so three of Parc Fermé's ePrix tracks stand in.
- The drivers' names.
- A season starts with Attack Mode, yellows with a safety car, weather by chance and tire wear on, and no compulsory stop. All can be changed before it begins, and then hold for every round.
- Leaving a round before its flag starts it again from the beginning, the same one.
- The garage only makes' chassis (two on each), colors and race numbers. They have no paintings, so they show their colors, like six of the teams.
- The off-season: contracts of one or two seasons. Money is only a budget for the two drivers, set by the team's place in the championship; nothing is saved up. At the start each team has one contract that ends after the first season. All numbers are in `data/market.json`.
- The ten spare drivers and the names of the newcomers.
- The player keeps the same team for good, but its maker can change.
- A make that comes in takes over the drivers and their contracts, and has its own race numbers and chassis. Any place can be given away, also the player's, and as many as they like. A make that left can come back. A spectator can do it too, and it is possible before the first season as well.
- On another chassis a team wears its two colors: a painting is drawn for one body (`outfit`).

## Next
- Oil partners: the engine's market has them, and VoltX would need real brands and something they do in a race. For now every team has one that pays nothing and is never shown.
- Changes of driver during a season, which the engine's market also has.
- Paintings for the six garage makes, and for painted teams on another chassis.

## Good to know
- The saved season is `format` 3. Older ones are read and go on: format 2 with the usual grid, format 1 with contracts dealt out as well. Who drives where comes from the season (`seatsOf`, `teamOf(season, driver)`), never from the file.
- Only the player's decisions of a winter are saved, and the rest is worked out again each time. So a change to the market's numbers can change a winter that is under way; if the market no longer takes a decision, that winter starts again.
- What a driver answers is worked out twice, in the engine and in `interest` for the screen. A test compares them: check it when the engine moves to a new tag.
- After many winters the field is about as strong and close as at the start (pace 82 +- 2, was 81.5 +- 2.3). A season run after ten winters: 11 winners, title open until the last round, 1.3 cars out a race. About 5 of 24 drivers change team in a winter, 3 in the first. `restless` sets that: at 0.25 it is 8, but then hardly anyone agrees to stay before the bidding, so that step means nothing.
- Two seasons measured (seeds 1 and 1001): 9 and 10 different winners in twelve races, the drivers' title open until the last round in both. The field is close: in the second season the champion was one of the slower drivers.
- Seen, not from here: with tire wear on, the pit wall's "empty on lap 3 like this" runs into "Tires 93%" (Play lane).
