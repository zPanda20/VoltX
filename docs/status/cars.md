# Cars and liveries: status

## Done
- The shared size, wheels and livery box for all three chassis (`assets/cars/README.md`).
- The arrow (Spark), near and far, after Luke's photos of the silver Spark concept. Waiting for Luke's opinion on the shape.
- The bruiser (Lola), near and far. Second shape, after Luke found the first too chunky; see below.
- The driver is the one from the LMP900 cars in livery-garage (Luke's choice), copied into `assets/cars/build/driver.ts`.
- `tests/cars.test.ts`: size, triangles, nodes, number plates, and that the files match the code.

## Left to do
- The game still shows box cars: see `docs/requests/cars.md`.
- The delta (Dallara).
- The livery template picture and a page to preview liveries. Nothing is painted yet.
- Places for makers' badges on the body, once `data/makes.json` exists.

## Good to know
- Luke's review of the arrow (December 26): the rear is good, so keep it. The first nose was too thin and pointed like a pencil: it must be wide and flat. The windscreen must reach far forward and stand higher than the helmet, with nothing over the driver's head, and sit on the car without a gap. From its highest point the glass runs back past the driver on both sides, down to the body beside the roll hoop, as Luke drew it on the side view. An upright rear edge looked worse to him. No halo.
- Luke's review of the bruiser (December 26): the first shape was too chunky (a thick nose, side pods like full-height boxes, tall square wheel covers). It is now lower and lighter: a thin nose that drops to a blunt end 54 cm wide, boxy side pods cut away underneath that lean in towards the rear, wheel covers just clear of the tires. Luke hasn't judged that version yet. It has a halo where the arrow has a screen, which is the builder's choice until Luke decides.
- At full lock (0.55 rad) the front wheels turn out past the covers, through the open wheel arch. They don't cut through the paint.
- The models are near the top of their triangle limits (3,500 and 800): the driver alone is 566.
- To look for holes: draw every mesh a second time with a bright `BackSide` material. The near car shows only hairlines; the far one still has a few dark gaps that don't show from a distance.
- 24 near models are about 84,000 triangles before shadows. The engine has no switching between near and far models, so the far one isn't used yet.
