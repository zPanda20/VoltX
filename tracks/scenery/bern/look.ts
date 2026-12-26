// Copied from Parc Fermé (client/src/race/trackside/looks.ts, commit 13e6e62): Bern's part.
import type { Look, Palette } from '../tempelhof/look.ts';

/** Something that stands beside the lap: at a place on it, or along a stretch (metres from the start line). */
export interface Extra {
  what: 'vip-hall' | 'bleachers' | 'flags' | 'crowd';
  at: number | [from: number, to: number];
  side: 'left' | 'right';
  /** Metres between the wall and the front of it, at least. */
  gap: number;
  /** Metres: how long it is (each one, if there are more), or how deep a crowd is. */
  size: number;
}

/** Flat farmland: hedges and round trees. */
const PALETTE: Palette = {
  sky: '#b7cde0',
  grass: ['#66794a', '#7b8b55', '#6c8350', '#758d58'],
  verge: '#82945f',
  trees: ['#3d5733', '#46613a', '#34502f', '#516b3d', '#5d7a42'],
  round: 0.85,
  tall: 1.05,
  full: false,
};

export interface BernLook extends Pick<Look, 'palette' | 'kerbs' | 'wall' | 'colours' | 'towns'> {
  /** How many corners have a stand, and how many of those a big one. */
  stands: [all: number, big: number];
  /** Where the footbridges cross the lap (m). */
  bridges: readonly number[];
  extras: readonly Extra[];
}

export const BERN: BernLook = {
  palette: PALETTE,
  kerbs: ['#c93434', '#efeee9'],
  wall: ['#a4a9ad', '#b9bdc0'],
  colours: ['#1c5fc0', '#efeee9', '#1b2b4a', '#23a7c4'],
  towns: ['BERN', 'BÄRENGRABEN'],
  stands: [7, 3],
  // At the top and bottom of Aargauerstalden and by Egelgasse, as on the plan for the residents (bsd-bern.ch).
  bridges: [171, 716, 1841],
  extras: [
    { what: 'vip-hall', at: 752, side: 'right', gap: 3, size: 44 },
    // The plan's stand on Laubeggstrasse. Its other one, outside turn 1, comes with the hall (race.ts).
    { what: 'bleachers', at: [2560, 2650], side: 'right', gap: 2.5, size: 26 },
    // Parc Fermé's own, ahead of the grid, where the houses leave room.
    { what: 'bleachers', at: [2230, 2500], side: 'left', gap: 2.5, size: 28 },
    { what: 'bleachers', at: [2230, 2500], side: 'right', gap: 2.5, size: 28 },
    // The plan's free zone on the river side of Aargauerstalden, and on the path below the rose garden.
    { what: 'crowd', at: [160, 663], side: 'right', gap: 2.4, size: 8 },
    { what: 'crowd', at: [219, 454], side: 'left', gap: 26, size: 5 },
    // The neighbours' zones above the road, down to Tavelplätzli.
    { what: 'crowd', at: [495, 678], side: 'left', gap: 12, size: 7 },
    { what: 'crowd', at: [785, 860], side: 'left', gap: 5, size: 8 },
    { what: 'crowd', at: [872, 927], side: 'left', gap: 8, size: 8 },
    { what: 'crowd', at: [944, 1006], side: 'left', gap: 9, size: 9 },
    // Parc Fermé's own again.
    { what: 'crowd', at: [1100, 1440], side: 'right', gap: 2.4, size: 5 },
    // Between the houses and the wall.
    { what: 'crowd', at: [1620, 1930], side: 'left', gap: 2.4, size: 4 },
    { what: 'crowd', at: [2060, 2540], side: 'right', gap: 2.4, size: 4 },
    { what: 'crowd', at: [2060, 2540], side: 'left', gap: 2.4, size: 4 },
    { what: 'flags', at: [450, 640], side: 'left', gap: 2, size: 42 },
    { what: 'flags', at: [2290, 2560], side: 'left', gap: 2, size: 42 },
  ],
};
