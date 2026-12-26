// Copied from Parc Fermé (client/src/race/trackside/burke.ts, commit 9cfa374). Only the letters and the hull.
import type { FlatBuilder, V3 } from '../build.ts';

/** Letters as strokes on a grid of 4 by 6, from the bottom left. Each number is a corner: column, then row. */
const LETTERS: Record<string, readonly string[]> = {
  0: ['06 46 40 00 06 40'],
  2: ['05 06 46 43 03 00 40'],
  4: ['26 02 42', '30 34'],
  6: ['46 06 00 40 43 03'],
  7: ['06 46 10'],
  9: ['00 40 46 06 03 43'],
  A: ['00 04 26 44 40', '02 42'],
  B: ['00 06 36 45 44 33 42 41 30 00', '03 33'],
  C: ['46 06 00 40'],
  E: ['46 06 00 40', '03 33'],
  F: ['46 06 00', '03 33'],
  H: ['00 06', '40 46', '03 43'],
  I: ['20 26'],
  K: ['00 06', '46 03 40'],
  L: ['06 00 40'],
  M: ['00 06 23 46 40'],
  N: ['00 06 40 46'],
  O: ['06 46 40 00 06'],
  P: ['00 06 46 43 03'],
  R: ['00 06 46 43 03', '23 40'],
  T: ['06 46', '26 20'],
  U: ['06 00 40 46'],
};

/** Draws a word about its middle, as lines from [right, up] to [right, up] in metres. */
export function strokes(word: string, high: number, line: (from: readonly [number, number], to: readonly [number, number]) => void): void {
  const cell = high / 6;
  const pitch = 6 * cell;
  [...word].forEach((letter, i) => {
    const left = (i - (word.length - 1) / 2) * pitch - 2 * cell;
    for (const stroke of LETTERS[letter] ?? []) {
      const points = stroke.split(' ').map((p) => [left + Number(p[0]) * cell, Number(p[1]) * cell] as const);
      points.slice(1).forEach((p, k) => line(points[k]!, p));
    }
  });
}

/** Six-sided, from ring to ring: along, half the width, bottom and top. The stripe runs along its side. */
export function hull(f: FlatBuilder, rings: readonly (readonly [z: number, half: number, low: number, high: number])[], colour: string, belt: string): void {
  const ring = ([z, half, low, high]: (typeof rings)[number]): V3[] => {
    const h = high - low;
    return [[half * 0.6, low, z], [half, low + h * 0.4, z], [half, low + h * 0.55, z], [half * 0.6, high, z], [-half * 0.6, high, z], [-half, low + h * 0.55, z], [-half, low + h * 0.4, z], [-half * 0.6, low, z]];
  };
  rings.slice(1).forEach((r, i) => {
    const [a, b] = [ring(rings[i]!), ring(r)];
    for (let k = 0; k < 8; k++) f.quad(a[k]!, b[k]!, b[(k + 1) % 8]!, a[(k + 1) % 8]!, k === 1 || k === 5 ? belt : colour);
  });
}
