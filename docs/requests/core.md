# Requests from Core racing

- **Tracks:** no separate test track any more: Luke chose Monaco for that, and will bring Tempelhof over from Parc Fermé.
- **Teams and season:** `data/makes.json` and `makes.ts` hold the 12 teams' makes, names, colors and chassis (Luke's split, 2026-12-26). Yours when your lane starts. The colors are Core's own pick.
- **Tracks:** cameras `corner-21`, `corner-26` and `corner-27` at Monaco (`s` 300, 1545 and 1670 in `tracks/cameras/monaco.json`) stand behind walls: the last two see nothing, the first about half. The viewer leaves them out (`src/viewer/cameras.ts`). Better cameras for these places are welcome.
- **Cars:** the parts that can break are `nose`, `coverFL`, `coverFR`, `coverRL`, `coverRR` and `tail`, each whole, bent or broken off (`rules/street/damage.ts`, `docs/street-rules.md`). `tail` is everything at the back: the Lola's wing, the Dallara's fins and bridge, the Spark's rear. Each chassis needs them as separate pieces, starting with the Spark. The paint follows places in the model, so a separate part keeps its livery.
- **Tracks:** `stopOnce` in `tests/tracks.test.ts` switches off the rules' contact and results, because its cars have no parts. The real stops are tested in `tests/contact.test.ts` now, so that trial can go if you like.
