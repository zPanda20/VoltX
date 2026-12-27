# Liveries

One painting for each car that has one: `<team id>-<seat>.webp`, 2048 x 1024, on the template of the livery box in
`assets/cars/cars.ts` (5 x 1.9 x 1.2 m, the engine's `liveryLayout`). `liveries.ts` lists them with their race numbers and
the two colours under each painting.

These are factory liveries painted by Luke's livery project (`zPanda20/livery-garage`, `liveries/voltx/`; merged there).
Change them there and copy them again.

| Files | Team | Chassis | Numbers |
|---|---|---|---|
| `aurelle-*` | aurelle | arrow | 8, 9 |
| `ashcombe-*` | ashcombe | bruiser | 20, 51 |
| `yunfeng-*` | yunfeng | bruiser | 88, 68 |
| `wyvern-*` | wyvern | bruiser | 6, 7 |
| `eisenwald-*` | eisenwald | delta | 33, 66 |
| `isarwerk-*` | isarwerk | delta | 27, 28 |

They carry the makers' names and badges, which Luke wants. With `"names": "standIn"` in `data/makes.json` they are not worn
and these cars show their team's colours. Versions without the branding are not painted yet.

The other six teams have no painting and show their colours.
