import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHASSIS } from '../assets/cars/cars.ts';
import { SEATS } from '../data/drivers.ts';
import { GARAGE_ONLY, makeOf, MAKES } from '../data/makes.ts';
import { addressOf, standAt, standsOf } from '../src/garage/stands.ts';

const STANDS = standsOf(null);

test('the garage has every car on the grid, and the makes that wait for a place', () => {
  assert.equal(STANDS.length, MAKES.length + GARAGE_ONLY.length);
  assert.deepEqual(STANDS.filter((s) => s.races).flatMap((s) => s.numbers), MAKES.flatMap(({ id }) => SEATS.filter((seat) => seat.team === id).map((seat) => seat.number)));
  assert.equal(GARAGE_ONLY.length, 6);
  for (const { make, numbers } of STANDS) {
    assert.equal(numbers.length, 2, make.id);
    assert.ok(CHASSIS.includes(make.chassis), make.id);
    assert.equal(makeOf(make.id), make);
  }
});

test('no make and no number is there twice, and a make that waits has no seat', () => {
  const numbers = STANDS.flatMap((s) => s.numbers);
  assert.equal(new Set(numbers).size, numbers.length);
  assert.equal(new Set(STANDS.map((s) => s.make.id)).size, STANDS.length);
  for (const { id } of GARAGE_ONLY) assert.ok(!SEATS.some((seat) => seat.team === id) && !MAKES.some((make) => make.id === id), id);
});

test('an address leads back to the same team and car', () => {
  for (const stand of STANDS) for (const car of [null, 0, 1]) assert.deepEqual(standAt(STANDS, addressOf(stand, car)), { stand, car });
  assert.deepEqual(standAt(STANDS, ''), { stand: STANDS[0], car: null });
  assert.deepEqual(standAt(STANDS, '#nobody/9'), { stand: STANDS[0], car: null });
  // The number of another team's car.
  assert.equal(standAt(STANDS, '#ashcombe/8').car, null);
  assert.equal(standAt(STANDS, '#ashcombe/').car, null);
});
