# Cars and liveries: status

## Done
- The shared size, wheels and livery box for all three chassis (`assets/cars/README.md`).
- The arrow (Spark), near and far, after Luke's photos of the silver Spark concept. Waiting for Luke's opinion on the shape.
- The bruiser (Lola), near and far. Third shape, after two reviews by Luke; see below.
- The driver is the one from the LMP900 cars in livery-garage (Luke's choice), copied into `assets/cars/build/driver.ts`.
- `tests/cars.test.ts`: size, triangles, nodes, number plates, and that the files match the code.

## Left to do
- The game still shows box cars: see `docs/requests/cars.md`.
- The delta (Dallara).
- The livery template picture and a page to preview liveries. Nothing is painted yet.
- Places for makers' badges on the body, once `data/makes.json` exists.

## Good to know
- Luke's review of the arrow (December 26): the rear is good, so keep it. The first nose was too thin and pointed like a pencil: it must be wide and flat. The windscreen must reach far forward and stand higher than the helmet, with nothing over the driver's head, and sit on the car without a gap. From its highest point the glass runs back past the driver on both sides, down to the body beside the roll hoop, as Luke drew it on the side view. An upright rear edge looked worse to him. No halo.
- Luke's reviews of the bruiser (December 26): the first shape was too chunky (a thick nose, side pods like full-height boxes, tall square wheel covers). The second looked underdeveloped: large plain surfaces, and pods whose idea was there but not right. He also wants the same windscreen as on the others, so no halo. Now the pods are cut away underneath and run in behind a leaning shield ahead of the rear wheel, and the nose, the front wing and the wheel covers have more shape. Luke hasn't judged that one yet.
- At full lock (0.55 rad) the front wheels turn out past the covers, through the open wheel arch. They don't cut through the paint.
- The models are near the top of their triangle limits (3,500 and 800): the driver alone is 566.
- To look for holes: draw every mesh a second time with a bright `BackSide` material. The near car shows only hairlines; the far one still has a few dark gaps that don't show from a distance.
- 24 near models are about 84,000 triangles before shadows. The engine has no switching between near and far models, so the far one isn't used yet.
