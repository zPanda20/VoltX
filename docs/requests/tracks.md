# Requests from Tracks

## Core racing: put Bern in the track menu and the drama script

`tracks/` now has Bern (`bern`, `buildBern`, `BERN_CREDITS`). This patch adds it to the page (`?track=bern` and the
menu) and to `npm run drama -- --track bern`. Tried in Chromium: it races, with no errors in the console.
`git apply` it from the repo root (checked against `main` when written). `BERN_CREDITS` must be shown with Bern.

```diff
diff --git a/scripts/drama.ts b/scripts/drama.ts
index 2359f42..bff877a 100644
--- a/scripts/drama.ts
+++ b/scripts/drama.ts
@@ -17,9 +17,9 @@ import config from '../config/street.json' with { type: 'json' };
 import { PLANS } from '../rules/street/energy.ts';
 import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
 import { standInSetup } from '../src/viewer/standIn.ts';
-import { monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
+import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
 
-const TRACKS = { monaco, tempelhof, 'tempelhof-clockwise': tempelhofClockwise };
+const TRACKS = { monaco, bern, tempelhof, 'tempelhof-clockwise': tempelhofClockwise };
 
 /** About ten minutes at Monaco. The plan is 8 to 10. */
 const LAPS = option<number>('--laps', 5);
diff --git a/src/viewer/main.ts b/src/viewer/main.ts
index 33807fe..5d7b139 100644
--- a/src/viewer/main.ts
+++ b/src/viewer/main.ts
@@ -10,7 +10,8 @@ import { allSpots, cameraSpots } from './cameras.ts';
 import { standInSetup } from './standIn.ts';
 import { carSpec, type Chassis } from '../../assets/cars/cars.ts';
 import { makeOf } from '../../data/makes.ts';
-import { CREDITS, monaco, tempelhof, TEMPELHOF_CREDITS, tempelhofClockwise } from '../../tracks/index.ts';
+import { bern, BERN_CREDITS, CREDITS, monaco, tempelhof, TEMPELHOF_CREDITS, tempelhofClockwise } from '../../tracks/index.ts';
+import { buildBern } from '../../tracks/scenery/bern.ts';
 import { buildMonaco } from '../../tracks/scenery/monaco.ts';
 import { buildTempelhof } from '../../tracks/scenery/tempelhof.ts';
 
@@ -21,6 +22,7 @@ const FRAME_EVERY = 4;
 /** ?track= picks one of these, and so does the menu. */
 const TRACKS = {
   monaco: { label: 'Monaco', def: monaco, build: buildMonaco, credits: CREDITS },
+  bern: { label: 'Bern', def: bern, build: buildBern, credits: BERN_CREDITS },
   tempelhof: { label: 'Tempelhof, counterclockwise', def: tempelhof, build: () => buildTempelhof(tempelhof), credits: TEMPELHOF_CREDITS },
   'tempelhof-clockwise': { label: 'Tempelhof, clockwise', def: tempelhofClockwise, build: () => buildTempelhof(tempelhofClockwise), credits: TEMPELHOF_CREDITS },
 };
```

## Core racing: decide about walls and run-off

The rules have no `runoff`, so the engine stops cars at the road's edge.

- **Monaco:** the walls are drawn at the road's edge. Parc Fermé has 1.5 m of run-off there.
- **Tempelhof:** the walls are drawn where Parc Fermé has them, up to 22 m from the road on the outside of corners.
  The road's edge is a wall or a painted line, so cars hold the line as if it were a wall. A hard lean there would
  hit nothing anyone can see. `wallRoom` in `tracks/scenery/tempelhof.ts` reads the distances from `data.walls`; as
  `runoff.width` (and `paved`), it would let cars use that concrete. Change the rules' `version` if you do.

- **Bern:** as Tempelhof, with walls up to 12 m out at the Bear Pit (`data.walls`, read by the same `wallRoom`).
  Before adding it there: on the left at about 690 to 730 m and 760 to 800 m the ground rises through the outer
  tarmac, up to 1.6 m, from 3 m off the road, so cars could drive into it. Parc Fermé shows the same; the fix
  belongs in its `land.py`.

If Core adds run-off at Monaco, `roadside.ts` takes the walls as `barriers` in its second argument.

## Core racing: pit rules

`data.pitBoxes` and `data.pitLimit` are metres along the `pit` branch, 12 boxes (one a team). `pitBoxes.side` is
negative one way round and positive the other. The stop rule in `tests/tracks.test.ts` is only enough to try the lane.
