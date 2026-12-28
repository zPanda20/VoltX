# Play: status

The player's side of a race, in `src/play/`: pick a team, set the plan for its two cars, make live calls while they race. Milestone 3.

## Done
- **First screen** (`screens.ts`): one of the 12 teams or just watching, the track, and whether to see qualifying. The address keeps the choice: `?team=ashcombe`, or `?team=none` to watch. **Teams** in the controls comes back to it.
- **Plan** before the race, once the grid is known: for each car how it spreads its battery (even, early, late), how hard the driver races (clean, balanced, hard) and who decides about repairs. It says how many laps the battery would last flat out on this track.
- **Pit wall** (`panel.ts`) on the right during the race: place, gaps ahead and behind, battery against the plan, how many laps it lasts at the pace of the last one, what is broken, and how long the car would stand in its box for it. Calls: save, hold, attack; hip check, dive, let past; box, stay out. Keys Q W E R T Y U I for the first car, A S D F G H J K for the second. A click on a car's name stays with it.
- A hip check that is called waits up to 12 s of the race for a car alongside (`LEAN_WAITS`), because a car is beside another for only a moment.
- **Dive** goes for the car ahead at the next heavy corner. It stays lit until the race says it is over, and the pit wall says what came of it. It can't be called off.
- **Let past** is the swap: it belongs to the car in front, and pressing it again calls it off. A car has one order at a time: a dive ends a swap, and a swap a dive that hasn't gone in.
- **Box** and **Stay out** pressed again are taken back: the plan holds, or the driver decides.
- A call that is not made falls back to the plan and the driver. A refused one is taken back and says why.
- The player's cars are marked in the tower and the results, and the director shows them a little more often.

## Next
- Attack Mode and when to stop: with the Series rules, in milestone 4.

## Good to know
- With a team the picture runs 0.4 s behind the race instead of 1.5 (`DELAY_PLAYING` in `src/race/main.ts`), so that a call is seen to work at once. The director then sees less far ahead.
- `CarCalls` in `calls.ts` holds what was ordered. The engine answers a refused command with a copy, so it is matched by what it says. The panel tells it every event of the race once (`happened`): that is how a dive, a swap or a stop ends.
- "Over plan" reads the rules' own `spare` from the live race: it is not in the frames.
- "Lasts 6.6 of 5.5 laps" is normal while holding: the plan keeps some battery for the finale, where everyone drives harder.
