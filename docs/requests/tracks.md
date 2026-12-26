# Requests from Tracks

## Core racing: show Monaco in the viewer

`tracks/` now has Monaco and its scenery, but `src/viewer/` is Core's, so the page still runs the stand-in loop.
This patch makes the viewer race on Monaco. It was tried in Chromium with a 3-lap, 24-car race: no errors in the console.
`git apply` it from the repo root (checked against `main` when written).

What it does, in words:

- The race runs on `new Track(monaco)`. Everything that draws or films uses `world.track` (see `tracks/scenery/monaco.ts`).
- `world.group` replaces `buildTrackModel(track)`, and `world.solids` goes into `trackWorld`.
- `createStage` gets `world.stage`, then `world.setUp(stage)`.
- `world.beforeCamera` and `world.afterCamera` go round `rig.update`.
- `CREDITS` are shown on the page. The map's licence (ODbL) requires it.

The stand-in loop in `standIn.ts` can stay for the tests or go.

```diff
diff --git a/src/viewer/main.ts b/src/viewer/main.ts
index 86270fa..fa2937a 100644
--- a/src/viewer/main.ts
+++ b/src/viewer/main.ts
@@ -2,11 +2,13 @@
  * The plain viewer: runs a race in the page and shows it 1.5 s behind, through
  * the engine's director. ?seed=7&laps=5 picks the race.
  */
-import { createRace, createRaceContext, initPhysics, raceResults, standingsAt, step, TICK, TimelineBuffer, Track, writeFrame } from 'race-manager-3d-engine';
+import { createRace, createRaceContext, initPhysics, raceResults, sampleCar, standingsAt, step, TICK, TimelineBuffer, Track, writeFrame } from 'race-manager-3d-engine';
 import { buildCameraSpots, LiveDirector, trackWorld } from 'race-manager-3d-engine/director';
-import { AdaptiveResolution, buildTrackModel, CameraRig, CarField, createStage, Effects, prepareCar, RaceCar } from 'race-manager-3d-engine/render';
+import { AdaptiveResolution, CameraRig, CarField, createStage, Effects, prepareCar, RaceCar } from 'race-manager-3d-engine/render';
 import { street } from '../../rules/street/index.ts';
-import { BOX_CAR, buildBoxCar, COLORS, standInSetup, standInTrack } from './standIn.ts';
+import { BOX_CAR, buildBoxCar, COLORS, standInSetup } from './standIn.ts';
+import { CREDITS, monaco } from '../../tracks/index.ts';
+import { buildMonaco } from '../../tracks/scenery/monaco.ts';
 
 /** How far the picture runs behind the race, so the director can look ahead (s). */
 const DELAY = 1.5;
@@ -21,14 +23,19 @@ function wholeNumber(name: string, fallback: number, min: number, max: number) {
 
 async function start() {
   await initPhysics();
-  const track = new Track(standInTrack);
+  const world = buildMonaco();
+  const track = world.track;
   const setup = standInSetup(wholeNumber('seed', 7, 0, 2 ** 31 - 1), wholeNumber('laps', 5, 1, 50));
-  const race = createRace(createRaceContext(track, street), setup, { frames: 'latest' });
+  const race = createRace(createRaceContext(new Track(monaco), street), setup, { frames: 'latest' });
   const buffer = new TimelineBuffer(race.info(), FRAME_EVERY);
   buffer.addFrame(0, writeFrame(race));
 
-  const stage = createStage(document.querySelector<HTMLCanvasElement>('#view')!, track);
-  stage.scene.add(buildTrackModel(track));
+  const stage = createStage(document.querySelector<HTMLCanvasElement>('#view')!, track, world.stage);
+  world.setUp(stage);
+  stage.scene.add(world.group);
+  const credits = document.body.appendChild(document.createElement('p'));
+  credits.textContent = CREDITS.join(' ');
+  credits.style.cssText = 'position:fixed;right:8px;bottom:4px;margin:0;max-width:60vw;font:10px sans-serif;color:#fff;text-shadow:0 0 3px #000;text-align:right';
   const effects = new Effects();
   stage.scene.add(effects.object);
   const template = prepareCar(buildBoxCar(), BOX_CAR);
@@ -44,7 +51,7 @@ async function start() {
       }),
     ),
   );
-  const spots = buildCameraSpots(track, trackWorld(track));
+  const spots = buildCameraSpots(track, trackWorld(track, world.solids));
   const rig = new CameraRig(stage, track, spots, effects);
   const director = new LiveDirector(buffer, track, spots);
   const resolution = new AdaptiveResolution(stage.renderer);
@@ -69,10 +76,14 @@ async function start() {
     }
     time = Math.min(target, buffer.endTime);
     const next = director.update(time, dt);
-    if (next !== shot) rig.cutTo(next.cam, next.spot);
+    const cut = next !== shot;
+    if (cut) rig.cutTo(next.cam, next.spot);
     shot = next;
     field.update(buffer, time, dt);
+    const view = { car: sampleCar(buffer, time, shot.car), flying: shot.cam === 'heli', cut, seconds: dt };
+    world.beforeCamera(stage, view);
     rig.update(buffer, time, shot.car, dt);
+    world.afterCamera(stage, view);
   }
 
   function showOrder() {
```

## Core racing: decide about walls and run-off

The rules have no `runoff`, so the engine stops cars at the road's edge, and the walls are drawn there.
Parc Fermé has 1.5 m of run-off at Monaco, with the walls that far out. If Core adds run-off, `roadside.ts`
has to draw the walls from `barriersOf(track, runoff.width)` instead.

## Core racing: use the test track

`test` from `tracks/index.ts` is ready. It can replace `standInTrack` in `src/viewer/standIn.ts` and in
`tests/street.test.ts`.
