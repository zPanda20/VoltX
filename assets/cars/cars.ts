/**
 * What the game needs to know about the cars. All three chassis share the size, the wheels' places and the livery box.
 *
 *   loadCar(url, carSpec('arrow'))   // url of arrow.glb, or arrow-far.glb
 *
 * The chassis have shape names here. Who makes them, and their badges, belong in data/makes.json.
 * Meters: +X the car's left, +Y up, +Z the front, origin on the ground under the middle of the car.
 */
import { type CarSpec, liveryLayout, type PlateSpot } from 'race-manager-3d-engine/render';

/** The hitbox and the axles, the same as `vehicle` in config/street.json. Every chassis fills the length and the width; the height is the most it may have. */
export const SIZE = { length: 4.8, width: 1.75, height: 1.1, wheelbase: 3.1 };

/** The wheels: how far out their middles are, front and rear, and their radius. The same on every chassis. */
export const WHEELS = { front: 0.71, rear: 0.69, radius: 0.33 };

/** The livery template's box: a little more than the car. Changing it moves every livery already painted. */
export const LIVERY_BOX = { length: 5, width: 1.9, height: 1.2 };
export const LAYOUT = liveryLayout(LIVERY_BOX);

export type Chassis = 'arrow' | 'bruiser' | 'delta';

/** Where the race numbers go: on the nose and on both flanks. */
const PLATES: Record<Chassis, PlateSpot[]> = {
  arrow: [
    { name: 'nose', center: [0, 0.47, 1.225], normal: [0, 1, 0.2356], up: [0, 0, -1], width: 0.25 },
    { name: 'left', center: [0.66, 0.395, -0.12], normal: [1, 0, 0], up: [0, 1, 0], width: 0.28 },
    { name: 'right', center: [-0.66, 0.395, -0.12], normal: [-1, 0, 0], up: [0, 1, 0], width: 0.28 },
  ],
  bruiser: [
    { name: 'nose', center: [0, 0.4905, 1.225], normal: [0, 1, 0.2404], up: [0, 0, -1], width: 0.25 },
    { name: 'left', center: [0.77, 0.422, -0.15], normal: [1, 0, -0.06], up: [0, 1, 0], width: 0.25 },
    { name: 'right', center: [-0.77, 0.422, -0.15], normal: [-1, 0, -0.06], up: [0, 1, 0], width: 0.25 },
  ],
  delta: [
    { name: 'nose', center: [0, 0.496, 1.225], normal: [0, 1, 0.232], up: [0, 0, -1], width: 0.25 },
    { name: 'left', center: [0.823, 0.36, -0.905], normal: [1, 0, 0.15], up: [0, 1, 0], width: 0.24 },
    { name: 'right', center: [-0.823, 0.36, -0.905], normal: [-1, 0, 0.15], up: [0, 1, 0], width: 0.24 },
  ],
};

export const CHASSIS = Object.keys(PLATES) as Chassis[];

export const carSpec = (chassis: Chassis): CarSpec => ({
  /** Material name to team color. */
  livery: { Paint: 1, Paint2: 2 },
  layout: LAYOUT,
  plates: PLATES[chassis],
  lamps: { Taillight: { color: '#ff2a2a', strength: 1.5 } },
  /** Where smoke comes out. */
  engine: [0, 0.6, -1.6],
});
