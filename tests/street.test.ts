import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { before, test } from "node:test";
import {
  createRace,
  createRaceContext,
  initPhysics,
  raceChecksum,
  raceRecord,
  raceResults,
  replayRace,
  step,
  Track,
  type Race,
  type RaceContext,
} from "race-manager-3d-engine";
import { street } from "../rules/street/index.ts";
import { CHASSIS } from "../assets/cars/cars.ts";
import { makeOf, MAKES } from "../data/makes.ts";
import { GRID, standInSetup, standInTrack } from "../src/viewer/standIn.ts";

let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(standInTrack), street);
});

function run(seed: number, on = ctx): Race {
  const race = createRace(on, standInSetup(seed, 3), { frames: "none" });
  // Ten minutes is far longer than three laps take.
  while (!race.finished && race.tick < 60 * 600) step(race);
  return race;
}

test("24 cars race to the flag", () => {
  const race = run(1);
  assert.ok(race.finished);
  const results = raceResults(race);
  assert.equal(results.length, GRID);
  assert.equal(new Set(results.map((r) => r.car)).size, GRID);
  assert.ok(
    race.cars.filter((c) => c.finished).length >= GRID - 4,
    "most of the field finishes",
  );
});

test("the same seed gives the same race, another seed another one", () => {
  const first = raceChecksum(run(2));
  assert.equal(raceChecksum(run(2)), first);
  assert.notEqual(raceChecksum(run(3)), first);
});

test("a saved race replays exactly", () => {
  const race = run(4);
  assert.equal(
    raceChecksum(replayRace(ctx, JSON.parse(JSON.stringify(raceRecord(race))))),
    raceChecksum(race),
  );
});

test("hills change the race", () => {
  const hilly = {
    ...standInTrack,
    elevation: { plane: { h0: 0, dhdx: 0.05, dhdz: 0 }, bumps: [] },
  };
  const checksum = (def: typeof standInTrack, rules: typeof street) =>
    raceChecksum(run(5, createRaceContext(new Track(def), rules)));
  const seenOnly = { ...street, slopes: false };
  assert.notEqual(checksum(hilly, street), checksum(hilly, seenOnly));
  // On the flat the setting makes no difference, so the hill is what did it.
  assert.equal(
    checksum(standInTrack, street),
    checksum(standInTrack, seenOnly),
  );
});

test("every make has two cars, and every chassis as many", () => {
  const teams = standInSetup(1, 1).entries.map(({ driver }) => driver.team);
  const cars = teams.map((team) => makeOf(team).chassis);
  for (const { id } of MAKES)
    assert.equal(teams.filter((t) => t === id).length, 2, id);
  for (const chassis of CHASSIS)
    assert.equal(
      cars.filter((c) => c === chassis).length,
      GRID / CHASSIS.length,
      chassis,
    );
});

test("the rules import only the engine, themselves and their config, and stay deterministic", () => {
  const dir = new URL("../rules/street/", import.meta.url);
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
    (f) => f.endsWith(".ts"),
  );
  assert.ok(files.length > 0);
  for (const file of files) {
    const url = new URL(file.replaceAll("\\", "/"), dir);
    const code = readFileSync(url, "utf8").replace(
      /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
      "",
    );
    for (const [, from] of code.matchAll(
      /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g,
    )) {
      const target = from!.startsWith(".") ? new URL(from!, url).href : "";
      const own =
        target.startsWith(dir.href) ||
        target.startsWith(new URL("../config/", import.meta.url).href);
      assert.ok(
        own || from === "race-manager-3d-engine",
        `${file} imports ${from}`,
      );
    }
    assert.doesNotMatch(
      code,
      /Math\.(random|sin|cos|tan|a?sinh?|acos|atan2?|exp|log\w*|pow|hypot)\b|\*\*|Date\.now|new Date|performance\./,
      file,
    );
  }
});

test("the shared types match what the rules send", async () => {
  const { CHANNELS, unpackParts } = await import("../shared/street.ts");
  const { packParts, PARTS } = await import("../rules/street/damage.ts");
  assert.deepEqual(street.channels, [...CHANNELS]);
  const parts = Object.fromEntries(
    PARTS.map((part, i) => [part, i % 3]),
  ) as ReturnType<typeof unpackParts>;
  assert.deepEqual(unpackParts(packParts(parts)), parts);
});

test("what a car is doing is only said of a car that is racing, and rolling does not flicker", async () => {
  const { unpackDoing } = await import("../shared/street.ts");
  // On this short loop someone leans in about one race in five, so it takes a few races to see all three.
  const seen = { rolling: 0, attacking: 0, leaning: 0, changes: 0 };
  let races = 0;
  for (let seed = 1; seed <= 12 && seen.leaning === 0; seed++, races++) {
    const race = createRace(ctx, standInSetup(seed, 2), {
      frames: "none",
    }) as Race<any, any>;
    const was = race.cars.map(() => false);
    while (!race.finished && race.tick < 60 * 900) {
      step(race);
      for (const car of race.cars) {
        const doing = unpackDoing(street.channelValues!(race, car)[3]!);
        if (car.finished || car.path !== "main" || car.state !== "drive")
          assert.ok(
            !doing.rolling && !doing.attacking,
            `car ${car.idx} is ${car.state} on ${car.path}`,
          );
        if (doing.rolling) seen.rolling++;
        if (doing.attacking) seen.attacking++;
        if (doing.leaning) seen.leaning++;
        if (doing.rolling !== was[car.idx]) seen.changes++;
        was[car.idx] = doing.rolling;
      }
    }
  }
  assert.ok(
    seen.rolling > 0 && seen.attacking > 0 && seen.leaning > 0,
    JSON.stringify(seen),
  );
  // Fewer than 30 lifts a lap for each car: Monaco has 19 corners.
  assert.ok(
    seen.changes / 2 < 30 * 2 * 24 * races,
    `${seen.changes} changes in ${races} races`,
  );
});
