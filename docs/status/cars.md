# Cars and liveries: status

## Done
- The shared size, wheels and livery box for all three chassis (`assets/cars/README.md`).
- The arrow (Spark), near and far, after Luke's photos of the silver Spark concept. Waiting for Luke's opinion on the shape.
- `tests/cars.test.ts`: size, triangles, nodes, number plates, and that the files match the code.

## Left to do
- The game still shows box cars: see `docs/requests/cars.md`.
- The bruiser (Lola) and the delta (Dallara), when Luke asks.
- The livery template picture and a page to preview liveries. Nothing is painted yet.
- Places for makers' badges on the body, once `data/makes.json` exists.

## Good to know
- The arrow has a low screen and a roll hoop and no halo, like the car in the photo. That was a choice of the builder, not of Luke.
- At full lock (0.55 rad) the front wheels turn out past the covers, through the open wheel arch. They don't cut through the paint.
- 24 near models are about 80,000 triangles before shadows. The engine has no switching between near and far models, so the far one isn't used yet.
