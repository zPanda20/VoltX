# Requests from Tracks

## 1. Broadcast: load a track's scenery before the picture (apply first)

Parc Fermé's 11 other E-Prix circuits are in `tracks/parc.ts`. Their scenery is a few MB, so the page should fetch it
only when one of them is picked, which makes building it asynchronous. This patch is safe on its own.
`git apply` it from the repo root.

```diff
diff --git a/src/race/main.ts b/src/race/main.ts
index 3d4cfa0..2e51f03 100644
--- a/src/race/main.ts
+++ b/src/race/main.ts
@@ -67,7 +67,7 @@ interface Show {
 
 async function start(loading: HTMLElement, note: HTMLElement) {
   const track = trackId(params.get('track'));
-  const entry = { ...TRACKS[track], name: TRACK_NAMES[track] };
+  const entry = { ...TRACKS[track], name: TRACK_NAMES[track]! };
   // Until the season says who drives: the stand-in field, in any order. Qualifying sets the grid.
   const event: EventSetup = { seed: wholeNumber('seed', 7, 0, 2 ** 27), laps: wholeNumber('laps', 5, 1, 50), entries: standInSetup(0, 1).entries };
   setText(note, `Loading ${entry.name}`);
@@ -128,7 +128,7 @@ async function start(loading: HTMLElement, note: HTMLElement) {
   // Building the town and working out the racing lines take a few seconds: let the page say so first.
   await nextFrame();
   const road = new Track(entry.def);
-  const picture = new Picture(canvas, track);
+  const picture = new Picture(canvas, track, await entry.build());
   const contexts: Partial<Record<Session['rules'], RaceContext>> = {};
   const contextFor = (rules: Session['rules']) => (contexts[rules] ??= createRaceContext(road, rules === 'street' ? street : qualifying));
 
diff --git a/src/race/picture.ts b/src/race/picture.ts
index 897ccdf..6a9db95 100644
--- a/src/race/picture.ts
+++ b/src/race/picture.ts
@@ -54,8 +54,8 @@ export class Picture {
   private director!: LiveDirector;
 
   /** The track's world, without cars: `show` brings a session's. */
-  constructor(canvas: HTMLCanvasElement, id: TrackId) {
-    this.world = TRACKS[id].build();
+  constructor(canvas: HTMLCanvasElement, id: TrackId, world: Scene) {
+    this.world = world;
     const track = this.world.track;
     this.stage = createStage(canvas, track, this.world.stage);
     this.world.setUp(this.stage);
diff --git a/src/race/session.ts b/src/race/session.ts
index 7dc8010..c80f9f3 100644
--- a/src/race/session.ts
+++ b/src/race/session.ts
@@ -1,5 +1,7 @@
 /** What the broadcast shows: one event on one track, session after session. The sessions themselves are Core's (shared/street.ts). */
-import type { TrackId } from '../../shared/tracks.ts';
 
 /** The circuits' names on the graphics. The menu's labels also say which way round. */
-export const TRACK_NAMES: Record<TrackId, string> = { monaco: 'Monaco', bern: 'Bern', tempelhof: 'Berlin Tempelhof', 'tempelhof-clockwise': 'Berlin Tempelhof' };
+export const TRACK_NAMES: Record<string, string> = {
+  monaco: 'Monaco', bern: 'Bern', tempelhof: 'Berlin Tempelhof', 'tempelhof-clockwise': 'Berlin Tempelhof',
+  'hong-kong': 'Hong Kong', london: 'London', marrakesh: 'Marrakesh', 'montreal-street': 'Montreal', 'new-york': 'New York', paris: 'Paris',
+  'punta-del-este': 'Punta del Este', rome: 'Rome', santiago: 'Santiago', 'sao-paulo': 'São Paulo', seoul: 'Seoul' };
```

## 2. Core racing: put the 11 circuits in the track menu and the drama script (after 1)

Checked together with patch 1: typecheck, all tests and the build pass, and Rome, London and Seoul race in Chromium
with no errors in the console.

```diff
diff --git a/scripts/drama.ts b/scripts/drama.ts
index f8d2f40..483d494 100644
--- a/scripts/drama.ts
+++ b/scripts/drama.ts
@@ -18,8 +18,9 @@ import { PLANS } from '../rules/street/energy.ts';
 import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
 import { standInSetup } from '../src/viewer/standIn.ts';
 import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
+import { PARC } from '../tracks/parc.ts';
 
-const TRACKS = { monaco, bern, tempelhof, 'tempelhof-clockwise': tempelhofClockwise };
+const TRACKS = { monaco, bern, tempelhof, 'tempelhof-clockwise': tempelhofClockwise, ...Object.fromEntries(Object.entries(PARC).map(([id, { def }]) => [id, def])) };
 
 /** About ten minutes at Monaco. The plan is 8 to 10. */
 const LAPS = option<number>('--laps', 5);
diff --git a/shared/tracks.ts b/shared/tracks.ts
index b5750db..c70e31d 100644
--- a/shared/tracks.ts
+++ b/shared/tracks.ts
@@ -1,16 +1,37 @@
 /** The tracks a page can race on, with their scenery, credits and fixed cameras. */
 import { bern, BERN_CREDITS, CREDITS, monaco, tempelhof, TEMPELHOF_CREDITS, tempelhofClockwise } from '../tracks/index.ts';
+import { PARC, type ParcId } from '../tracks/parc.ts';
 import { buildBern } from '../tracks/scenery/bern.ts';
 import { buildMonaco, type Scene } from '../tracks/scenery/monaco.ts';
 import { buildTempelhof } from '../tracks/scenery/tempelhof.ts';
 import { allSpots, cameraSpots } from './cameras.ts';
 
+/** Parc Fermé's circuits bring a few MB of scenery, so a page fetches it only when one of them is picked. */
+const parc = (id: ParcId, label: string) => ({
+  label,
+  def: PARC[id].def,
+  build: async (): Promise<Scene> => (await import('../tracks/scenery/parc.ts')).buildParc(PARC[id].def),
+  credits: PARC[id].credits,
+  spots: allSpots,
+});
+
 /** `build` makes the scenery; `spots` the fixed cameras the director may use in it. */
 export const TRACKS = {
   monaco: { label: 'Monaco', def: monaco, build: buildMonaco, credits: CREDITS, spots: cameraSpots },
   bern: { label: 'Bern', def: bern, build: buildBern, credits: BERN_CREDITS, spots: allSpots },
   tempelhof: { label: 'Tempelhof, counterclockwise', def: tempelhof, build: () => buildTempelhof(tempelhof), credits: TEMPELHOF_CREDITS, spots: allSpots },
   'tempelhof-clockwise': { label: 'Tempelhof, clockwise', def: tempelhofClockwise, build: () => buildTempelhof(tempelhofClockwise), credits: TEMPELHOF_CREDITS, spots: allSpots },
+  'hong-kong': parc('hong-kong', 'Hong Kong'),
+  london: parc('london', 'London'),
+  marrakesh: parc('marrakesh', 'Marrakesh'),
+  'montreal-street': parc('montreal-street', 'Montreal'),
+  'new-york': parc('new-york', 'New York'),
+  paris: parc('paris', 'Paris'),
+  'punta-del-este': parc('punta-del-este', 'Punta del Este'),
+  rome: parc('rome', 'Rome'),
+  santiago: parc('santiago', 'Santiago'),
+  'sao-paulo': parc('sao-paulo', 'São Paulo'),
+  seoul: parc('seoul', 'Seoul'),
 } satisfies Record<string, { label: string; def: unknown; build: () => unknown; credits: unknown; spots: (scene: Scene) => unknown }>;
 export type TrackId = keyof typeof TRACKS;
 
diff --git a/src/viewer/main.ts b/src/viewer/main.ts
index 77bfc44..db07b53 100644
--- a/src/viewer/main.ts
+++ b/src/viewer/main.ts
@@ -34,7 +34,7 @@ async function start() {
     address.searchParams.set('track', menu.value);
     location.href = address.href;
   });
-  const world = build();
+  const world = await build();
   const track = world.track;
   const drawn = standInSetup(wholeNumber('seed', 7, 0, 2 ** 31 - 1), wholeNumber('laps', 5, 1, 50));
   const road = new Track(def);
```

## Core racing: decide about walls and run-off

The rules have no `runoff`, so the engine stops cars at the road's edge.

- **Monaco:** the walls are drawn at the road's edge. Parc Fermé has 1.5 m of run-off there.
- **Tempelhof:** the walls are drawn where Parc Fermé has them, up to 22 m from the road on the outside of corners.
  The road's edge is a wall or a painted line, so cars hold the line as if it were a wall. A hard lean there would
  hit nothing anyone can see. `wallRoom` in `tracks/scenery/tempelhof.ts` reads the distances from `data.walls`; as
  `runoff.width` (and `paved`), it would let cars use that concrete. Change the rules' `version` if you do.

- **The 11 Parc Fermé circuits** in `tracks/parc.ts`: as Tempelhof, with the walls in `data.walls`.
- **Bern:** as Tempelhof, with walls up to 12 m out at the Bear Pit (`data.walls`, read by the same `wallRoom`).
  Before adding it there: on the left at about 690 to 730 m and 760 to 800 m the ground rises through the outer
  tarmac, up to 1.6 m, from 3 m off the road, so cars could drive into it. Parc Fermé shows the same; the fix
  belongs in its `land.py`.

If Core adds run-off at Monaco, `roadside.ts` takes the walls as `barriers` in its second argument.

## Core racing: pit rules

`data.pitBoxes` and `data.pitLimit` are metres along the `pit` branch, 12 boxes (one a team). `pitBoxes.side` is
negative one way round and positive the other. The stop rule in `tests/tracks.test.ts` is only enough to try the lane.
