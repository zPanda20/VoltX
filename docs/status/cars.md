# Cars and liveries: status

## Done
- The shared size, wheels and livery box for all three chassis (`assets/cars/README.md`).
- The arrow (Spark), near and far, after Luke's photos of the silver Spark concept.
- The bruiser (Lola), near and far. Fourth shape, approved by Luke; see below.
- The delta (Dallara), near and far. Luke picked its nose and its screen.
- The driver is the one from the LMP900 cars in livery-garage (Luke's choice), copied into `assets/cars/build/driver.ts`.
- All three cars can be damaged: six parts, each whole, bent or broken off (`assets/cars/README.md`, Damage).
- Eight factory liveries from Luke's livery project are on four teams (`liveries/README.md`), with their race numbers.
- `tests/cars.test.ts`: size, triangles, nodes, number plates, and that the files match the code.

## Left to do
- The game doesn't show the damage yet: see `docs/requests/cars.md`.
- Once PR 16 is in: a test that its list of parts and the one in `assets/cars/damage.ts` are the same, in the same order.
- The livery template picture and a page to preview liveries. The other eight teams have no painting.
- Versions of the eight liveries without the makers' branding, for `"names": "standIn"`. Until then those cars show their team's colours.
- Places for makers' badges on the body.

## Good to know
- Luke's review of the arrow (December 26): the rear is good, so keep it. The first nose was too thin and pointed like a pencil: it must be wide and flat. The windscreen must reach far forward and stand higher than the helmet, with nothing over the driver's head, and sit on the car without a gap. From its highest point the glass runs back past the driver on both sides, down to the body beside the roll hoop, as Luke drew it on the side view. An upright rear edge looked worse to him. No halo.
- Luke's reviews of the bruiser (December 26): the first shape was too chunky (a thick nose, side pods like full-height boxes, tall square wheel covers). The second looked underdeveloped: large plain surfaces, and pods whose idea was there but not right. He also wants the same windscreen as on the others, so no halo. Now the pods are cut away underneath and run in behind a leaning shield ahead of the rear wheel, and the nose, the front wing and the wheel covers have more shape. Luke found that one much better and approved it.
- The delta's middle is its own on purpose: the first draft, with the arrow's side pods and engine cover, looked too much like the arrow. Luke's notes on it (December 26): the first front, two wide prongs round a blue wedge, looked goofy; out of three new ones Luke picked the low fork. The screen is the arrow's.
- At full lock (0.55 rad) the front wheels turn out past the covers, through the open wheel arch. They don't cut through the paint.
- Triangles, near and far: arrow 3,496 and 800, bruiser 3,386 and 768, delta 3,146 and 790. The limits are 3,500 and 800, so there is little room for more parts. The driver alone is 566.
- To look for holes: draw every mesh a second time with a bright `BackSide` material. The near car shows only hairlines; the far one still has a few dark gaps that don't show from a distance.
- 24 near models, eight of each chassis, are about 80,000 triangles before shadows. The engine has no switching between near and far models, so the far one isn't used yet.
