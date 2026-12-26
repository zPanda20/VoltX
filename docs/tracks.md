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

## Sources and credits

The game has to show `CREDITS` wherever it shows the circuit.

- **Shape, town, coast:** © OpenStreetMap contributors, [Open Database License](https://openstreetmap.org/copyright), by way of Protomaps. `monaco.json`, `land/` and `town/` hold data derived from it.
- **Heights:** laser survey, about 0.5 m grid, © Mapterhorn.
- **Tunnel:** road heights from Formula 1 car data, 2025, TracingInsights-Archive/2025 (Apache 2.0).

## How far to trust it

- The survey and the F1 cars' own heights agree to 0.12 m (median) and 0.8 m (largest), outside the tunnel.
- Tunnel banking, the height inside it (5.6 m) and the outer wall are estimates.
- Road width is 10 m, 8.5 m above the lower half of the hairpin.
- Landmarks' heights and details are our own impression of the real ones.

## Test track

A measuring tool for the race rules, not one of the circuits. `test` in `tracks/index.ts`, id `test`.

| Lap | Width | Grid | Pit lane |
|---|---|---|---|
| 2,182 m, flat | 12 m, 10 m in the tight section | 24 slots | 304 m, 12 boxes |

- Two straights (480 and 466 m) into slow corners of about 17 m radius: one after the start, one into a hairpin turn.
- A tight section of about 240 m: a run of bends of about 20 m radius, where passing should be hard.
- Three medium corners (43 to 59 m) between the two, and a fourth onto the pit straight.
- No scenery and no cameras.

It is drawn from straights and arcs in `tracks/build/test.ts`. Change the shape there, then
`npx tsx tracks/build/test.ts` writes `tracks/test.json`. Drama numbers measured on it hold only for
the same shape.

## Still to do

- Tempelhof and Berne, when Luke says to start them.
- Pitching the three invented circuits.
