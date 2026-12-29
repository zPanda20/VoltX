# Play: status

The player's side of a race, in `src/play/`: pick a team, set the plan for its two cars, make live calls while they race. Milestone 3.

## Done
- **First screen** (`screens.ts`): watch as a spectator (the bright button above the teams) or run one of the 12 teams, the track, and whether to see qualifying. The rules and conditions count for both. The address keeps the choice: `?team=ashcombe`, or `?team=none` to watch. **Setup** in the controls comes back to it.
- **Plan** before the race, once the grid is known: for each car how it spreads its battery (even, attack first, save first), how hard the driver races (clean, balanced, elbows out) and who decides about repairs. **A chart shows the battery plan** (`chart.ts`, Luke, 2026-12-28, after Parc Fermé's tire strategy): a bar for each lap with what it takes, the stretches of attack, even and save under it, and what is left. Each choice has the same as a thin strip, so the three can be compared.
- **Pit wall** (`panel.ts`) on the right during the race: place, gaps ahead and behind, the same chart small, battery against the plan, the lap it runs empty on if it would, what is broken, and how long the car would stand in its box for it. Calls: save, stick to plan, attack; let past, box; clean, balanced, elbows out. Keys Q to O for the first car, A to L for the second. A click on a car's name stays with it.
- **The small chart:** solid bars are laps driven, faint ones what the present call makes of the rest, a white line on each what the plan gives it, red stripes laps without battery. With the mouse on another call it shows that one.
- **Stay out** is only there while the driver wants to come in for repairs (`wouldStop`), and not when the plan already says never (Luke).
- **No calls to dive or to lean on a car (Luke):** the player only says how aggressive the driver should be, in the plan and live on the pit wall. The driver decides the rest. Neither gets a caption, because both happen all the time. Say "elbows out" or "lean on", never the old hockey word for it.
- **Let past** is the swap: it belongs to the car in front, and pressing it again calls it off.
- **Box** and **Stay out** pressed again are taken back: the plan holds, or the driver decides.
- A call that is not made falls back to the plan and the driver. A refused one is taken back and says why.
- The player's cars are marked in the tower and the results, and the director shows them a little more often.

- **Series rules:** the first screen switches Attack Mode on and picks the kind of pit stop (only for repairs, pit boost, car swap). The address keeps it: `?rules=attackMode,carSwap`. All off is the default.
- **Their plans** are choices beside the battery: early, middle or late for Attack Mode, a slider for the exact lap of the stop (Luke), and with pit boost the three lengths of charge with what each brings. The chart marks them in rows of their own under their laps (purple for Attack Mode), and the bars and what is left follow the stop. The second car's charge is planned a lap before the first's, because the two share a box.
- **On the pit wall:** a purple button calls Attack Mode for the next time round (P and `;`), and shows how many are left or the seconds that still run. Box says Swap car or Charge while the compulsory stop can be made. Stay out comes up on the lap of the stop too, except on the last one for it. The small chart has the marks, outlined when planned and solid when done. A row of its own moves the stop a lap (− and +) and changes the length of the charge, until the car comes in.
- Before a car swap, Stay out is only offered while the battery lasts another lap: otherwise the rules bring the car in anyway. `lastsLonger` in `calls.ts` works that out, and the note says when it is too close to tell.
- A plan to stay out with damage doesn't mean the compulsory stop: `CarCalls.stopDue` takes that order back for the lap of the stop.
- **In the picture:** the zone is painted on the road (`src/race/zone.ts`) and is a purple dot on the map. A car in Attack Mode has a purple battery in the tower. No captions for it: it happens nearly 50 times a race.

## Next
- Luke tests races with the series rules and the conditions on. A yellow makes the compulsory stop cheap (`cheapNow`). A lap picked in the plan holds: the pit wall only says that a stop costs less now, and Charge or Swap car takes it.

## Good to know
- With a team the picture runs 0.4 s behind the race instead of 1.5 (`DELAY_PLAYING` in `src/race/main.ts`), so that a call is seen to work at once. The director then sees less far ahead.
- `CarCalls` in `calls.ts` holds what was ordered. The engine answers a refused command with a copy, so it is matched by what it says. The panel tells it every event of the race once (`happened`): that is how a swap or a stop ends.
- "Over plan" reads the rules' own `spare` from the live race: it is not in the frames.
- `rules/street/forecast.ts` works out what the battery does to the flag under a call. It only reads. For a car that attacks all race it was within half a lap of the race in 12 races of 12 (Monaco, Bern, Tempelhof).
