# Tracks

The Tracks lane owns this file and `tracks/`.

## Monaco

The full Grand Prix lap (Luke's choice, instead of the short one in `CLAUDE.md`), copied from Parc Fermé at commit `6984684`.

| Lap | Height range | Grid | Pit lane |
|---|---|---|---|
| 3,333 m (official 3,337 m), 19 corners | 41.9 m | 24 slots | 615 m, 12 boxes |

| Path | What |
|---|---|
| `tracks/monaco.json` | The circuit in the engine's format, unchanged |
| `tracks/cameras/monaco.json` | TV cameras, unchanged |
| `tracks/land/monaco.json` | Hills, coast, quays and the tunnel, unchanged |
| `tracks/town/monaco.json` | Buildings, streets, trees and boats, unchanged |
| `tracks/index.ts` | `monaco` (with its cameras) and `CREDITS` |
| `tracks/scenery/` | What draws it. `monaco.ts` is the way in |

The data is built by Parc Fermé's `tracks/source/` (`build.py`, `land.py`, `town.py`), which stays there.
To change the circuit, change it there and copy the four files again.

**Where the scenery differs from Parc Fermé:**

- Walls stand at the road's edge, not 1.5 m out, because VoltX has no run-off (`docs/requests/tracks.md`).
  Kerbs lie inside them.
- No tyre walls, and no distant hills behind the real land.
- No rain.

## Monaco: sources and credits

The game has to show `CREDITS` wherever it shows the circuit.

- **Shape, town, coast:** © OpenStreetMap contributors, [Open Database License](https://openstreetmap.org/copyright), by way of Protomaps. `monaco.json`, `land/` and `town/` hold data derived from it.
- **Heights:** laser survey, about 0.5 m grid, © Mapterhorn.
- **Tunnel:** road heights from Formula 1 car data, 2025, TracingInsights-Archive/2025 (Apache 2.0).

## How far to trust it

- The survey and the F1 cars' own heights agree to 0.12 m (median) and 0.8 m (largest), outside the tunnel.
- Tunnel banking, the height inside it (5.6 m) and the outer wall are estimates.
- Road width is 10 m, 8.5 m above the lower half of the hairpin.
- Landmarks' heights and details are our own impression of the real ones.

## Tempelhof

Berlin's Formula E layout on the old airport's apron, copied from Parc Fermé at commit `9cfa374`. It is run both ways round,
as two tracks: `tempelhof` (counterclockwise, the usual way) and `tempelhofClockwise`.

| Lap | Height range | Grid | Pit lane |
|---|---|---|---|
| 2,340 m (official 2,355 m), 10 corners | flat | 24 slots | 558 m, 12 boxes |

| Path | What |
|---|---|
| `tracks/berlin.json`, `tracks/berlin-clockwise.json` | The two circuits, unchanged |
| `tracks/cameras/berlin*.json` | TV cameras, unchanged |
| `tracks/airfield/berlin.json` | The city, streets, parks and trees around the airport, unchanged |
| `tracks/index.ts` | `tempelhof`, `tempelhofClockwise` and `TEMPELHOF_CREDITS` |
| `tracks/scenery/tempelhof.ts`, `tracks/scenery/tempelhof/` | What draws it: `buildTempelhof(def)` |

The data is built by Parc Fermé's `tracks/source/` (`build.py`, `airfield.py`), which stays there.
To change the circuit, change it there and copy the files again.

**Where it differs from Parc Fermé:**

- VoltX has no run-off yet, so cars stop at the road's edge. The walls are drawn where Parc Fermé has them: within
  1 m of the road on about 80 to 90% of the lap, up to 22 m out in places. See `docs/requests/tracks.md`.
- Where the walls stand away from the road, the kerbs lie outside the road, as in Parc Fermé.
- No debris fence within 5 m of a TV camera, or its wires would fill the picture.
- No rain.

**Sources.** The road was traced on Berlin's aerial photo of April 2023 and its heights are flat (Luke). Terminal
outline, streets and parks: © OpenStreetMap contributors (ODbL), so `TEMPELHOF_CREDITS` has to be shown. Aerial photo
and building heights: Geoportal Berlin (dl-de/zero-2-0, no credit required).

**How far to trust it.** Road edges are good to about half a metre. Pit boxes, speed limits, the exact start line and
the heights of garages and stands are estimates.

## Bern

The 2019 Swiss E-Prix street circuit, copied from Parc Fermé at commit `13e6e62`. Parc Fermé runs it one way, so VoltX does too.

| Lap | Height range | Grid | Pit lane |
|---|---|---|---|
| 2,716 m (official 2,750 m), 13 corners | 56.6 m | 24 slots, 489 m before the finish line | 12 boxes |

| Path | What |
|---|---|
| `tracks/bern.json` | The circuit, unchanged |
| `tracks/cameras/bern.json` | TV cameras, unchanged (two are left out in `index.ts`, see below) |
| `tracks/land/bern.json`, `tracks/town/bern.json` | The hills and the Aare; buildings, streets, trees and bridges, unchanged |
| `tracks/index.ts` | `bern` and `BERN_CREDITS` |
| `tracks/scenery/bern.ts`, `tracks/scenery/bern/` | What draws it: `buildBern()` |

The data is built by Parc Fermé's `tracks/source/` (`build.py`, `land.py`, `town.py`), which stays there.
To change the circuit, change it there and copy the four files again.

**Where it differs from Parc Fermé:**

- VoltX has no run-off yet, so cars stop at the road's edge. The walls are drawn where Parc Fermé has them: about 2 m
  off the road, up to 12 m at the Bear Pit. See `docs/requests/tracks.md`.
- Two cameras by the pit lane stand inside the garages there, so they are left out. The engine would put one of its own
  back on the garages' back wall, so `bern.ts` gives the cameras a wall there that is never drawn.
- No debris fence within 9 m of a TV camera.
- The tarmac out to the walls is drawn in strips, which also applies to Tempelhof.
- No rain.

**Sources.** Track shape and town: © OpenStreetMap contributors (ODbL), by way of Protomaps. Heights: © swisstopo,
swissALTI3D, by way of Mapterhorn. The game has to show `BERN_CREDITS` wherever it shows the circuit.

**How far to trust it** (Parc Fermé's notes): road width is measured from kerb to kerb; the width in the hairpins, the
walls and the pit boxes are estimates, as are almost all building heights. Where the walls stand far out at the Bear Pit,
the ground of the survey rises through the tarmac in places, as in Parc Fermé.

## Parc Fermé's other E-Prix circuits

Eleven more, copied from Parc Fermé at the commit in `tracks/parc/COMMIT`. All have 24 grid slots, a pit lane and 12 boxes.

| Id | Circuit | Lap |
|---|---|---|
| `hong-kong` | Central Harbourfront, 2016-19 | 1,876 m |
| `london` | ExCeL, 2023 on, partly indoors | 2,076 m |
| `marrakesh` | Moulay El Hassan, 2016-22 | 2,964 m |
| `montreal-street` | Maison de Radio-Canada, 2017 | 2,711 m |
| `new-york` | Red Hook, 2021-22 | 2,269 m |
| `paris` | Les Invalides, 2016-19 | 1,913 m |
| `punta-del-este` | Punta del Este | 2,706 m |
| `rome` | EUR, 2018-19 | 2,839 m |
| `santiago` | Parque O'Higgins, 2019 | 2,422 m |
| `sao-paulo` | Anhembi, 2023 on | 2,916 m |
| `seoul` | Jamsil, as first announced | 2,815 m |

| Path | What |
|---|---|
| `tracks/parc/` | A copy of Parc Fermé's track data, TV cameras and drawing code, in its own folder layout. Never edit it by hand |
| `tracks/parc/sync.ts` | Makes that copy: `npx tsx tracks/parc/sync.ts ../parc-ferme` |
| `tracks/parc.ts` | `PARC`: each circuit with its cameras and credits |
| `tracks/scenery/parc.ts` | `buildParc(def)`, which draws any of them |

Unlike Monaco, Bern and Tempelhof, the drawing code is not rewritten for VoltX: it is Parc Fermé's, so a fix or a new
decoration there arrives by running the script again. To add another of its circuits, add its id to `IDS` in the script
and a line to `tracks/parc.ts`.

**Where they differ from Parc Fermé:**

- No run-off yet: cars stop at the road's edge, and the walls are drawn where Parc Fermé has them.
- Some of its saved TV cameras stand inside the pit garages. `tracks/parc.ts` leaves them out, moves two at London that
  stood behind a wall, and `buildParc` keeps the engine from putting its own cameras in the garages.
- No rain.

**Sources and credits.** Each entry in `PARC` has `credits`, which the game has to show with the circuit. How far to
trust each one: `docs/tracks.md` in Parc Fermé. Santiago's, Marrakesh's and Punta del Este's heights are approximate there.

## Still to do

- Pitching the three invented circuits.
