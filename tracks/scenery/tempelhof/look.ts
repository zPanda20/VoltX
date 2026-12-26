// Copied from Parc Fermé (client/src/race/trackside/looks.ts and imolaPits.ts, commit 9cfa374): Berlin's part only.
import type { Frame } from '../build.ts';

export interface Palette {
  sky: string;
  grass: readonly [string, string, string, string];
  verge: string;
  trees: readonly string[];
  /** Share of trees with a round crown instead of a cone. */
  round: number;
  tall: number;
  /** Round trees have crowns that come down low. */
  full: boolean;
}

export interface Look {
  palette: Palette;
  kerbs: readonly [string, string];
  wall: readonly [string, string];
  /** Of the teams' stands on the pit wall, the flags and the garages. */
  colours: readonly string[];
  /** What the boards with the town's names say. */
  towns: readonly [string, string];
  /** Where the haze starts and ends (m). */
  haze: [near: number, far: number];
  horizon: { tvTower: number; city: { bearing: number; spread: number; towers: number; height: number } };
}

const RED = '#c93434';
const WHITE = '#efeee9';
const BLUE = '#1f56a8';

/** Everything stands where the aerial photo of race week shows it: see paddock.ts. */
export const BERLIN: Look = {
  palette: {
    sky: '#b7cde0',
    grass: ['#66794a', '#7b8b55', '#6c8350', '#758d58'],
    verge: '#82945f',
    trees: ['#4d6a3a', '#5a7540', '#6b7f47', '#465f36', '#7a8a52'],
    round: 0.85,
    tall: 1.05,
    full: true,
  },
  kerbs: [RED, WHITE],
  wall: ['#4d8fd6', WHITE],
  colours: [BLUE, WHITE, RED],
  towns: ['BERLIN', 'TEMPELHOF'],
  haze: [600, 2500],
  // The television tower at Alexanderplatz, 368 m high and 4.8 km away.
  horizon: { tvTower: 10, city: { bearing: 5, spread: 60, towers: 26, height: 60 } },
};

/** What stands around the pits and the lap, beyond what paddock.ts draws itself. */
export interface OwnPits {
  /** Ground that nothing else may stand on. */
  taken: { frame: Frame; long: number; deep: number }[];
  /** Rows for the trucks and tents. */
  trucks: { frame: Frame; long: number }[];
  tents: { frame: Frame; long: number }[];
  /** Rows of parked cars. */
  cars: { frame: Frame; long: number }[];
  /** Lines along which people stand. */
  crowds: [x: number, z: number][][];
  /** Open stands along the walls, with a debris fence in front: how many rows, and the colour of the seats. */
  stands: { frame: Frame; long: number; rows: number; seats: string }[];
}
