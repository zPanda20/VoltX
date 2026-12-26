/** Writes the car models: `npx tsx assets/cars/build/main.ts`. */
import { writeFileSync } from 'node:fs';
import { carFiles } from './files.ts';

for (const { file, bytes, triangles } of carFiles()) {
  writeFileSync(new URL(`../${file}`, import.meta.url), bytes);
  console.log(`${file}: ${triangles} triangles, ${Math.round(bytes.length / 1024)} KB`);
}
