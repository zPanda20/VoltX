# Conditions: status

Full course yellows, rain and tire wear, in `rules/street/conditions/`. Milestone 4. How they work and what each number does: "Conditions" in `docs/street-rules.md`.

## Done
- The rules for all three, asked for in `setup.conditions` and off when left out. `npm run drama` has `--yellows`, `--rain` and `--wear`.
- Events for the pages: `yellow`, `yellow-ends`, `green`, `weather` (`shared/street.ts`).

## Next
1. Switches on the first screen, signs for a yellow and the weather, the forecast and the tires on the pit wall, and rain in the picture. The engine draws spray by itself for `wetness` damp or wet.
2. Fresh tires in the box, a stop that is cheaper under a yellow, and Attack Mode off under one (`neutral(race)`): after the Series rules.
3. The safety car. The field has to queue behind it, which needs a change in `race-manager-3d-engine`.

## Good to know
- Nothing here may draw from `race.rng`, or every race changes. Use `drawn`.
- `race.setGrip` is quick for a grip the engine has seen before, a full energy map is not (0.1 to 0.3 s): maps are made before the start.
- A lap under a yellow is not a clean lap, and in the rain a clean lap is held against a flat-out lap on an equally wet road.
