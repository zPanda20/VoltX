# Requests from Tracks

## Core racing: let the page race on Tempelhof

`tracks/` now has Tempelhof both ways round. This patch adds `?track=tempelhof` and `?track=tempelhof-clockwise` to the
viewer; without it the page runs Monaco as before. Tried in Chromium: no errors in the console.
`git apply` it from the repo root (checked against `main` when written).

- `BLIND` in `src/viewer/cameras.ts` lists Monaco's camera ids, so the other tracks take `allSpots`.
- `TEMPELHOF_CREDITS` must be shown with Tempelhof. The OpenStreetMap licence requires it.

```diff
diff --git a/src/viewer/main.ts b/src/viewer/main.ts
index 7f72611..05d163b 100644
--- a/src/viewer/main.ts
+++ b/src/viewer/main.ts
@@ -6,17 +6,25 @@ import { createRace, createRaceContext, initPhysics, raceResults, sampleCar, sta
 import { LiveDirector } from 'race-manager-3d-engine/director';
 import { AdaptiveResolution, CameraRig, CarField, createStage, Effects, loadCar, RaceCar } from 'race-manager-3d-engine/render';
 import { street } from '../../rules/street/index.ts';
-import { cameraSpots } from './cameras.ts';
+import { allSpots, cameraSpots } from './cameras.ts';
 import { standInSetup } from './standIn.ts';
 import { carSpec, type Chassis } from '../../assets/cars/cars.ts';
 import { makeOf } from '../../data/makes.ts';
-import { CREDITS, monaco } from '../../tracks/index.ts';
+import { CREDITS, monaco, tempelhof, TEMPELHOF_CREDITS, tempelhofClockwise } from '../../tracks/index.ts';
 import { buildMonaco } from '../../tracks/scenery/monaco.ts';
+import { buildTempelhof } from '../../tracks/scenery/tempelhof.ts';
 
 /** How far the picture runs behind the race, so the director can look ahead (s). */
 const DELAY = 1.5;
 /** Ticks between two frames of the picture. */
 const FRAME_EVERY = 4;
+/** ?track= picks one of these. */
+const TRACKS = {
+  monaco: { def: monaco, build: buildMonaco, credits: CREDITS },
+  tempelhof: { def: tempelhof, build: () => buildTempelhof(tempelhof), credits: TEMPELHOF_CREDITS },
+  'tempelhof-clockwise': { def: tempelhofClockwise, build: () => buildTempelhof(tempelhofClockwise), credits: TEMPELHOF_CREDITS },
+};
+
 /** Every near model in assets/cars, by file. A new chassis needs no change here. */
 const MODELS = import.meta.glob<string>(['../../assets/cars/*.glb', '!**/*-far.glb'], { query: '?url', import: 'default', eager: true });
 
@@ -33,10 +41,12 @@ async function loadChassis(chassis: Chassis) {
 
 async function start() {
   await initPhysics();
-  const world = buildMonaco();
+  const asked = new URLSearchParams(location.search).get('track') ?? 'monaco';
+  const { def, build, credits: text } = TRACKS[asked in TRACKS ? (asked as keyof typeof TRACKS) : 'monaco'];
+  const world = build();
   const track = world.track;
   const setup = standInSetup(wholeNumber('seed', 7, 0, 2 ** 31 - 1), wholeNumber('laps', 5, 1, 50));
-  const race = createRace(createRaceContext(new Track(monaco), street), setup, { frames: 'latest' });
+  const race = createRace(createRaceContext(new Track(def), street), setup, { frames: 'latest' });
   const buffer = new TimelineBuffer(race.info(), FRAME_EVERY);
   buffer.addFrame(0, writeFrame(race));
 
@@ -44,7 +54,7 @@ async function start() {
   world.setUp(stage);
   stage.scene.add(world.group);
   const credits = document.body.appendChild(document.createElement('p'));
-  credits.textContent = CREDITS.join(' ');
+  credits.textContent = text.join(' ');
   credits.style.cssText = 'position:fixed;right:8px;bottom:4px;margin:0;max-width:60vw;font:10px sans-serif;color:#fff;text-shadow:0 0 3px #000;text-align:right';
   const effects = new Effects();
   stage.scene.add(effects.object);
@@ -64,7 +74,8 @@ async function start() {
       }),
     ),
   );
-  const spots = cameraSpots(world);
+  // The cameras Core leaves out are Monaco's.
+  const spots = def === monaco ? cameraSpots(world) : allSpots(world);
   const rig = new CameraRig(stage, track, spots, effects);
   const director = new LiveDirector(buffer, track, spots);
   const resolution = new AdaptiveResolution(stage.renderer);
```

## Core racing: decide about walls and run-off

The rules have no `runoff`, so the engine stops cars at the road's edge.

- **Monaco:** the walls are drawn at the road's edge. Parc Fermé has 1.5 m of run-off there.
- **Tempelhof:** the walls are drawn where Parc Fermé has them, up to 22 m from the road on the outside of corners.
  The road's edge is a wall or a painted line, so cars hold the line as if it were a wall. A hard lean there would
  hit nothing anyone can see. `wallRoom` in `tracks/scenery/tempelhof.ts` reads the distances from `data.walls`; as
  `runoff.width` (and `paved`), it would let cars use that concrete. Change the rules' `version` if you do.

If Core adds run-off at Monaco, `roadside.ts` takes the walls as `barriers` in its second argument.

## Core racing: pit rules

`data.pitBoxes` and `data.pitLimit` are metres along the `pit` branch, 12 boxes (one a team). `pitBoxes.side` is
negative one way round and positive the other. The stop rule in `tests/tracks.test.ts` is only enough to try the lane.
