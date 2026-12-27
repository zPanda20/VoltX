# Broadcast: status

The race as television would show it, in `src/race/`. It is the game's page, `index.html` (Luke, 2026-12-26: it runs smoothly, and the main address should open it). `race.html`, its first address, still shows it. Core's plain viewer is `viewer.html`, for checks.

## Done
- With `?team=<id>` the viewer runs that team: the first screen, the plan and the pit wall are the Play lane's (`docs/status/play.md`). `?team=none` only watches, and checks from the console need one of the two.
- **The whole event in one page:** qualifying group after group, the shootout, then the race on the grid they made (`nextSession` from Core, `start` in `main.ts`). After each session a sheet with the laps, and buttons: the next session, skip to the race (the rest of qualifying then runs without a picture), or a look around. `?from=race` goes straight to the race, on the qualified grid.
- In qualifying the tower shows the quickest lap and what the others are short of it, and "Out lap" or "Flying" for a car without a lap (`timedRows`). Captions: quickest, provisional pole, P2 and so on for each lap, and in the shootout who goes out (`timedCaptionFor`). The director knows a finished lap as a moment. No battery is shown: none is counted. From the second group on the sheet marks who would be in the shootout as things stand; the shootout's sheet shows each car's lap from its group.
- `index.html?track=bern&seed=7&laps=5`: a race from the lights to the results, simulated in the page while it is watched. The picture runs 1.5 s behind, so the director can cut to something just before it happens.
- Timing tower: place, team colours, number, code, places won or lost, a mark for bent or broken parts, the battery, and the gap to the leader or to the car ahead. A car in the pit lane shows PIT. A click on a row stays with that car; Director gives the picture back.
- The director knows the series' own moments: hip checks, parts that break off, pit stops and empty batteries (`STREET_DIRECTOR` in `picture.ts`).
- Captions, one at a time: lights out, new leader, hip check and what came of it, damage, hard contact, in the pits, out of energy, final lap, fastest lap, winner (`story.ts`).
- Lift and coast is seen: a car's battery bar turns green while it is off the power into a corner, and orange while it spends energy to attack. The driver card says it in words. The mark stays up for half a second at least.
- Driver card with the battery, and the rival's when the picture is about two cars. Start lights. Track map with the pit lane.
- Pause, 1×, 2× and 4×, skip to the result, full screen, the track menu. Space, 1, 2, 4 and Escape do the same.
- Results: time or gap, grid place and places won, best lap, battery left, stops and damage. Then the next race, the same one again, or a look around.
- Phones: upright the tower shows the front three and the cars around the one in the picture.

## Next
- An idea: the rear light could blink while a car lifts and coasts, as on the real cars. That needs lamps in the car models (Cars lane).
- Qualifying takes 15 to 20 minutes at 1× (Monaco 20: a group is about 4 minutes, the shootout 4.4). Luke is fine with that, given the speeds and the two skip buttons (2026-12-26). Not built: a way to watch several cars of a group at once, or to cut the waiting short.
- Replays: instant ones after a big moment, and the best moments before the results. The engine's `Replays` works on the race so far.
- Sound.

## Good to know
- One `Picture` (town, cars' models, effects) serves every session: `picture.show(setup, view)` puts the session's cars on the road with a new camera rig and director.
- Nothing here touches the race: `tests/broadcast.test.ts` checks that a race watched live in uneven steps is the same race.
- Events of a live race can arrive after their own time (an overtake counts once it has held). The buffer sorts them in among the earlier ones, so `CaptionQueue` knows the events it has read by themselves, not by their place in the list.
- The camera rig divides by the time that passed, so a frame with none (paused) moves it on by 1/240 s instead.
- In the console: `voltx.goTo(40)` stops the page's clock and shows 40 s, `voltx.goTo(40, 6)` stays with the seventh car on the grid, `voltx.run(2)` lets two seconds pass, `voltx.skip()` goes to the session's results, `voltx.press(0)` presses the first button of the results (then wait until `voltx.ready()`). They draw only the last frame: a cloud machine without a graphics card takes minutes otherwise.
- Not measured: frames per second on a laptop. The cloud machine has no graphics card. The picture is the plain viewer's, plus the graphics, which are page elements.
- Lap times are whole ticks (1/60 s), so two cars can share the best lap to the thousandth.
