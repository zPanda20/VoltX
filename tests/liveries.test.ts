import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LAYOUT } from '../assets/cars/cars.ts';
import { MAKES } from '../data/makes.ts';
import { fileOf, LIVERIES, liveryOf } from '../liveries/liveries.ts';
import { standInSetup } from '../src/viewer/standIn.ts';

const folder = new URL('../liveries/', import.meta.url);

/** Width and height out of a WebP's header. */
function sizeOf(file: Buffer): [number, number] {
  const chunk = file.toString('latin1', 12, 16);
  if (chunk === 'VP8 ') return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
  if (chunk === 'VP8X') return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1];
  const bits = file.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

test('every livery has its painting, on the template, and every painting is listed', () => {
  assert.deepEqual(readdirSync(folder).filter((f) => f.endsWith('.webp')).sort(), LIVERIES.map(fileOf).sort());
  for (const livery of LIVERIES) assert.deepEqual(sizeOf(readFileSync(new URL(fileOf(livery), folder))), [LAYOUT.width, LAYOUT.height], fileOf(livery));
});

test('each painted car is on the grid with its number, and no number is twice', () => {
  const drivers = standInSetup(1, 1).entries.map((e) => e.driver);
  assert.equal(new Set(drivers.map((d) => d.number)).size, drivers.length);
  for (const livery of LIVERIES) {
    assert.ok(MAKES.some((make) => make.id === livery.team), livery.team);
    assert.equal(drivers.filter((d) => d.team === livery.team && d.number === livery.number).length, 1, `${livery.team} ${livery.number}`);
  }
});

test('the branded paintings are only worn with the real names', () => {
  for (const { team, number } of LIVERIES) {
    assert.ok(liveryOf(team, number, 'real'));
    assert.equal(liveryOf(team, number, 'standIn'), undefined);
  }
});
