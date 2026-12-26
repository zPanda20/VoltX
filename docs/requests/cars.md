# Requests from Cars and liveries

- **Core racing:** show the arrow instead of the box cars in `src/viewer/main.ts`. Tried locally with 24 cars, and it works:

  ```ts
  import { carSpec } from '../../assets/cars/cars.ts';
  import arrowUrl from '../../assets/cars/arrow.glb?url';
  // and import loadCar instead of prepareCar
  const template = await loadCar(arrowUrl, carSpec('arrow'));
  ```

  Drop `BOX_CAR` and `buildBoxCar` from the import of `./standIn.ts` as well, or the typecheck fails on unused names. Then they can go from `standIn.ts` too.
- **Core racing, optional:** a script `"cars": "tsx assets/cars/build/main.ts"` in `package.json`, and `assets` in `include` in `tsconfig.json`.
- **Core racing, answer to your request:** 4.8 x 1.75 m with 3.1 m between the axles stays. The livery box is now 5 x 1.9 x 1.2 m, in `assets/cars/cars.ts`.
