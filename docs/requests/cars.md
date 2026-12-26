# Requests from Cars and liveries

- **Core racing:** show the damage on the cars in `src/viewer/main.ts`, once the `damage` channel is there. Tried locally on the branch of PR 16, and it works:

  ```ts
  // Add sampleChannel to the import from 'race-manager-3d-engine'.
  import { damageFrom, DamageView, loadCarParts } from '../../assets/cars/damage.ts';
  const PIECES = import.meta.glob<string>('../../assets/cars/*-parts.glb', { query: '?url', import: 'default', eager: true });

  // After field.setCars(cars); `cars` are the RaceCars, in entry order.
  const parts = new Map(await Promise.all([...chassis].filter((c) => PIECES[`../../assets/cars/${c}-parts.glb`]).map(async (c) => [c, await loadCarParts(PIECES[`../../assets/cars/${c}-parts.glb`]!)] as const)));
  const damage = cars.map((car, i) => {
    const pieces = parts.get(makeOf(setup.entries[i]!.driver.team).chassis);
    return pieces && new DamageView(car, pieces);
  });

  // In advance(), after field.update(...).
  damage.forEach((view, i) => view?.show(damageFrom(sampleChannel(buffer, time, i, 'damage'))));
  ```

  The bruiser has its `-parts.glb` too, and the delta follows by itself once it has one. Leave `*-parts.glb` out of the `MODELS` glob: it isn't a chassis.
- **Core racing, answer to your request:** 4.8 x 1.75 m with 3.1 m between the axles stays. The livery box is now 5 x 1.9 x 1.2 m, in `assets/cars/cars.ts`.
