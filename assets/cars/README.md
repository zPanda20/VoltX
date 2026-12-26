# The cars

The three chassis share the size, the wheels, the driver and the livery template, and differ in shape.

| Name here | Maker (docs only) | Shape | Model |
|---|---|---|---|
| `arrow` | Spark | Slim flat nose, front wing that climbs into flowing wheel covers, long screen | Done |
| `bruiser` | Lola | Wide flat nose with a blunt end, square-shouldered side pods cut away underneath, a shield in front of each rear wheel, one big rear wing, long screen | Done |
| `delta` | Dallara | Low fork of a nose, sharp-edged triangle from the cockpit to the rear wheels, the arrow's screen, twin inlets and ridges, rear covers joined by a bridge, twin tail fins | Done |

The files, nodes and code use shape names only. Makers' names, logos and badges stay out of the models, so that another game can swap them.

![The arrow from three sides](arrow.jpg)
![The bruiser from three sides](bruiser.jpg)
![The delta from five sides](delta.jpg)

| File | |
|---|---|
| `arrow.glb` | The car, 3,496 triangles, no textures |
| `arrow-far.glb` | The same shape for far away, 800 triangles |
| `bruiser.glb`, `bruiser-far.glb` | 3,386 and 768 triangles |
| `delta.glb`, `delta-far.glb` | 3,146 and 790 triangles |
| `arrow-parts.glb`, `bruiser-parts.glb`, `delta-parts.glb` | The near car in pieces, for damage. See below |
| `damage.ts` | Shows damage on a car: `DamageView` |
| `cars.ts` | What the engine needs to know: `carSpec(chassis)`, the shared size and the livery box |
| `build/chassis.ts` | What all three share: materials, wheels, front suspension |
| `build/driver.ts` | The driver with helmet and HANS collar, the one from the garage's LMP900 cars |
| `build/bodywork.ts` | Parts that more than one can use: cockpit, screen, halo, engine cover, tail, floor |
| `build/arrow.ts` | The arrow's own shape, as lines along the car |
| `build/bruiser.ts` | The bruiser's own shape, the same way |
| `build/delta.ts` | The delta's own shape, with a roll hoop and an engine cover of its own |

Never edit a `.glb` by hand. Change the numbers, then run `npx tsx assets/cars/build/main.ts`. The tests fail if the files and the numbers don't match.

## Shared size

- 4.8 m long, 1.75 m wide, at most 1.1 m high, 3.1 m between the axles. The first two and the last are `vehicle` in `config/street.json`.
- Wheels: radius 0.33 m, centers at x ±0.71 (front) and ±0.69 (rear), z ±1.55.
- Livery box: 5 x 1.9 x 1.2 m, 197 pixels per meter. **Don't change it once a livery is painted.**

## Damage

![The arrow whole, bent and broken](arrow-damage.jpg)
![The bruiser whole, bent and broken](bruiser-damage.jpg)
![The delta whole, bent and broken](delta-damage.jpg)

All three can break. Six parts, by the names the race rules use: `nose` (with the front wing), `coverFL`, `coverFR`, `coverRL`, `coverRR` and `tail`. Each is whole, bent or broken off.

- **A whole car is not touched:** it is drawn from its own file, such as `arrow.glb`. Only a damaged one uses `arrow-parts.glb`.
- **The livery stays.** Paint follows the place of each point in the model file. Pieces are tilted as a whole or left out, and their points never change. Don't dent a piece by moving its points: the paint would slide.
- **Pieces are cut from the car's own shape** (`arrowParts` in `build/arrow.ts`, `bruiserParts` in `build/bruiser.ts`, `deltaParts` in `build/delta.ts`, `cut` in `build/mesh.ts`), so a change to the car changes them too. What a missing piece uncovers is added there: dark walls, a crash box behind the nose, and the gearbox with a rain light behind the tail. The last two are nodes of their own, `under_nose` and `under_tail`, only there while that part is damaged. Any part can have such a node. On the delta the dark walls behind the rear covers, the nose and the tail are in such nodes too, because a wall just under the paint shows as a hairline when seen edge-on. The race numbers are on parts that never break.
- **The bruiser's rear wing goes with its tail.** Its end plates stand on the wheel covers. For when a cover is gone, the tail has a thin metal stay under each plate, which is hidden inside the cover until then.
- **The delta's fins and bridge:** each fin goes with the rear cover it stands on. The bridge goes with the tail. It rests on the walls of the V behind the driver, so it doesn't hang in the air when a cover is gone.
- **A bent part stays above the road:** `DamageView` lifts it if it would hang through. Only the bruiser's nose needs that, by 7 mm.
- **Cost,** 24 arrows with shadows: 1,225 draw calls whole, the same with everything broken off, 1,369 with 24 bent noses, 1,945 with every part of every car bent. Whatever isn't bent is joined into one body, made once for each combination.

## Materials

| Name | On |
|---|---|
| `Paint` | Team color 1, most of the body |
| `Paint2` | Team color 2: front edge of the wing, spine, mirrors. See below |
| `Helmet` | The driver's helmet, kept apart so that each driver can get a color. See below |
| `Screen` | The windscreen, see-through and drawn on both sides |
| `Glass`, `Trim`, `Metal`, `Accent`, `Taillight`, `Tire`, `Rim` | The rest |

- **`Paint2` often doesn't show.** A livery covers `Paint` and `Paint2` alike, and so does the design the engine makes for a car without one. The colored wing edge and spine in the picture only appear where a livery is transparent.
- **All helmets are the same color for now.** The engine shares this material between all cars from one model. A color for each driver needs a change in the engine, or a copy of the material for each car in the game.

Each material on each node is a draw call, so think twice before adding one.
