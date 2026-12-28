# Conditions: status

Full course yellows, rain and tire wear, in `rules/street/conditions/`. Milestone 4. How they work and what each number does: "Conditions" in `docs/street-rules.md`.

## Done
- The rules for all three, asked for in `setup.conditions` and off when left out. `npm run drama` has `--yellows`, `--rain` and `--wear`.
- **On the page** (`src/race/conditions.ts` reads the events, `src/race/weather.ts` draws): Weather, Full course yellows and Tire wear on the first screen, all off to begin with. The address keeps them: `?rain=showers&yellows=1&wear=1`. A yellow counts down over the header, the weather stands beside the clock, the pit wall has the forecast and what is left of the tires. In the rain the sky is grey, the road dark and shiny, and drops fall, not under a roof. A stopped car is taken away when a yellow ends.
- Events for the pages: `yellow`, `yellow-ends`, `green`, `weather` (`shared/street.ts`).

## Next
1. Fresh tires in the box, and with a second car (`served` in `series/stops.ts`), and a stop that is cheaper under a yellow. Attack Mode is off under one already.
2. The safety car: built, and needs no change in the engine. Its own pull request comes next.

## Good to know
- The engine's full spray (`wetness` wet) is made for fields half this size: 24 cars vanish in it. So it comes only on a soaked road (`SPRAY_FROM`), and damp spray before that.
- To see a yellow early: `?track=monaco&from=race&team=none&yellows=1&rain=showers&wear=1&seed=19`, 17 s after the page's clock starts.
- Nothing here may draw from `race.rng`, or every race changes. Use `drawn`.
- `race.setGrip` is quick for a grip the engine has seen before, a full energy map is not (0.1 to 0.3 s): maps are made before the start.
- A lap under a yellow is not a clean lap, and in the rain a clean lap is held against a flat-out lap on an equally wet road.
