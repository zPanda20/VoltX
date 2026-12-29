# Conditions: status

Full course yellows, rain and tire wear, in `rules/street/conditions/`. Milestone 4. How they work and what each number does: "Conditions" in `docs/street-rules.md`.

## Done
- The rules for all three, asked for in `setup.conditions` and off when left out. `npm run drama` has `--yellows`, `--rain` and `--wear`.
- **Safety car** (`safetyCar.ts` here and in `src/race/`), as an option on top of the yellows. No engine change was needed. Raced 48 times on each of five tracks: the same as with yellows alone, and no target lost by it (Monaco's clean lap is 117 s for both; one plan won 52% at Marrakesh, 50% without).
- **On the page** (`src/race/conditions.ts` reads the events, `src/race/weather.ts` draws): Weather, Yellows and Tire wear on the first screen, all off to begin with. The address keeps them: `?rain=showers&yellows=1&wear=1` (`yellows=safety` with the safety car). A yellow counts down over the header, the weather stands beside the clock, the pit wall has the forecast and what is left of the tires. In the rain the sky is grey, the road dark and shiny, and drops fall, not under a roof. A stopped car is taken away when a yellow ends.
- **Fresh tires** at every stop, and drivers who know that a stop is cheap under a yellow and costs every place behind a safety car (rules version 21; `docs/street-rules.md`, Conditions). The safety car was raced together with charging and car swaps, called at six moments around the window: nobody got stuck, missed the stop or came out ahead of the line.
- **Punctures** with tire wear on (`punctures.ts`, rules version 23, Luke 2026-12-28): from worn tires, from bad luck, and more of both on a bent wheel hub. The pit wall says from when on the tires are in danger, and names a bent hub.
- Events for the pages: `hub`, `yellow`, `yellow-ends`, `green`, `weather` (`shared/street.ts`).
- **Races that are wet from start to flag**, at 20 laps (rules version 27). Drivers roll into the slower corners too, as in the dry, and whoever falls short of the plan makes up for it sooner: nobody runs dry any more (it was 6 to 7% at Bern and Marrakesh). Raced 48 times each at Monaco, Tempelhof, Bern, Seoul and Marrakesh: every target met, but at Monaco lifting costs 113 s over a full race where 120 is the least. Luke is asked whether that will do in the wet.

## Next
1. Monaco in the wet with Attack Mode, car swaps or pit boost: drivers are off the power 26, 24 and 22 m before a braking zone, where 30 is the target (24, 18 and 17 m before version 27). Everything else is met there, but for one plan that won 54% of 24 races with Attack Mode.
2. Rome in the wet: 4.9 cars within 5 s of the leader at half distance, target 6 (3.0 before version 27, when 12.8% of the cars ran dry; now none).
3. Longer races (Luke wants 20 laps, 2026-12-28): the sums of a stop go by laps that are left, so they carry over, but were set with races of 8. New tires bring more there and may be worth a stop by themselves under a yellow.

## Good to know
- Not from these rules, seen on the way: with car swaps on, cars touch 10 to 20 times a race on the way into, in and out of the pit lane, with or without a yellow.
- The engine's full spray (`wetness` wet) is made for fields half this size: 24 cars vanish in it. So it comes only on a soaked road (`SPRAY_FROM`), and damp spray before that.
- To see a yellow early: `?track=monaco&from=race&team=none&yellows=1&rain=showers&wear=1&seed=19`, 17 s after the page's clock starts.
- Nothing here may draw from `race.rng`, or every race changes. Use `drawn`.
- `race.setGrip` is quick for a grip the engine has seen before, a full energy map is not (0.1 to 0.3 s): maps are made before the start.
- A lap under a yellow is not a clean lap, and in the rain a clean lap is held against a flat-out lap on an equally wet road.
