# Teams and season: status

Milestone 5. `src/season/`, `data/drivers.json`, `data/season.json`.

## Done
- **24 fictional drivers** with a name, code, country, age and ratings, and who drives which seat (`data/drivers.json`). A number belongs to the seat. Single races use them too. Their ratings are the same numbers the race rules were tuned with, dealt out anew, and a test holds that: change them only together with `npm run drama`.
- **Calendar and points** (`data/season.json`): twelve rounds, six double-headers. 25-18-15-12-10-8-6-4-2-1, 3 for pole, 1 for the fastest lap if that driver is in the top ten.
- **The season** (`src/season/season.ts`): results by driver id, from which both tables are worked out. Equal points go to the better places. It lives in the browser's `localStorage` (`voltx-season`), and a round counts once, also with two tabs open.
- **Screens** (`src/season/screens.ts`): calendar with winners, drivers, teams, the result of any round. The next round starts with qualifying, straight at the race, or gives only its result (no picture; the player's drivers then make their own plans). The first page has the way in.
- `?season=home` is that screen. A race's address names its season and round (`?season=race&of=<seed>&round=3`), so an old one or a reload opens the season's screen instead of a later round. Add `&laps=3` to it for a quick check.
- **The garage** (`garage.html`, `src/garage/`): every team's two cars in 3D, to turn and look at, one or both. The 12 teams on the grid, and the six makes that never race (`garageOnly` in `data/makes.json`, `GARAGE_ONLY` in `data/makes.ts`; `MAKES` stays the grid). Reached from the first page and the season's screen. It saves nothing. `garage.html#ashcombe/51` is one car.
- `npx tsx scripts/season.ts --seeds 2` runs whole seasons on every core.

## Chosen by Claude, for Luke to overrule
- The six circuits: Hong Kong, Marrakesh, Monaco, Bern, Berlin (its second race clockwise) and Seoul. The three invented ones are not built, so three of Parc Fermé's ePrix tracks stand in.
- The drivers' names.
- A season starts with Attack Mode, yellows with a safety car, weather by chance and tire wear on, and no compulsory stop. All can be changed before it begins, and then hold for every round.
- Leaving a round before its flag starts it again from the beginning, the same one.
- The garage only makes' chassis (two on each), colors and race numbers. They have no paintings, so they show their colors, like six of the teams.

## Next
- The off-season: contracts and drivers moving between teams, with `race-manager-3d-engine/market`. It goes into `seasonAfter`, which now keeps every driver. `teamOf` and `field` read the seats from the file: they then have to come from the season, with a new `format` number.
- The garage, if Luke wants more than looking: a make from the garage taking a place on the grid, or another chassis for a team.

## Good to know
- Two seasons measured (seeds 1 and 1001): 9 and 10 different winners in twelve races, the drivers' title open until the last round in both. The field is close: in the second season the champion was one of the slower drivers.
- Seen, not from here: with tire wear on, the pit wall's "empty on lap 3 like this" runs into "Tires 93%" (Play lane).
