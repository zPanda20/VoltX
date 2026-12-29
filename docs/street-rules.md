# The street rules

How `rules/street/` races, for whoever tunes it. The numbers are in `config/street.json`. `npm run drama` measures them.

## Energy

- **The car (Luke, 2026-12-27: real Formula E pace).** The motor gives `racePower` kilowatts in the race and `qualifyingPower` in qualifying, on a car of `vehicle.mass` kilograms: all the tyres hold at low speed (`vehicle.accel`), then power divided by speed, so it pulls hard out of a corner and less and less as it goes faster. The air takes `dragArea` (drag coefficient times frontal area, m²) and the tyres `rolling`. `vehicle.maxSpeed` and `vehicle.accel` are only the most the engine itself allows; the rules drive under them. With `asphalt.grip` 1.43 a clean qualifying lap at Monaco is 1:29.0 to 1:30.5 (Luke's target: 1:28.5 to 1:30.9; it was 1:37.3), and a car reaches about 235 km/h there. A test holds the lap time.
- **The battery** is the real one's share for the distance: `usable` kilowatt-hours for a full race of `raceKm` kilometres (30 laps of Monaco), so an 8-lap race has 8/30 of it and is saved for like a full one (Luke). Nobody can drive flat out to the flag. The rules work out the cost of a lap at the start, by driving one car round the track on paper, so another track needs no new numbers. A track that takes more energy for each kilometre flat out, like Bern or São Paulo with their long straights, makes the cars save more than a slow, twisty one like London or Rome.
- **`thirst`** says how much of the paper car's energy counts against that battery. Our paper car takes about twice what Luke's numbers say a real one does flat out (4.3 kWh a lap at Monaco before braking wins 41% back; the real figure is 1.2 to 1.5 kWh a lap net), so the battery is sized by what it does to the race. Luke's first number was 13 to 20 s lost to lifting over 30 laps at Monaco, on clean laps. A car alone does that with `thirst` 0.56. But in a pack every car behind the leader takes about 14% less than the leader, so with that battery the pack hardly has to lift, the leader drives away and the racing dries up (24 races: 3 to 5 lead changes, 5 cars close, lifts of 15 m). Shown that, Luke chose about 110 s, and then said 120 to 160 s is fine if it makes the racing better. At 0.665, over 8 laps, a clean race lap is 4.0 s slower than a lap flat out, 120 s over 30 laps (100 races, every car's clean laps; damaged cars left out). Over 8 laps a smaller battery (0.685) raced no better on the same seeds and ran twice as many cars dry; over 20 laps it is what we use, see below. The plan ends with `reserve` (1.5%) in hand: with 0.6% the thirstiest cars ran dry 300 m before the flag. `npm run drama` prints the number.
- **A race is 20 laps** (Luke, 2026-12-28: 8 were too few to test Attack Mode, pit stops and tire wear). The battery grows with the distance, and with it everything counted in shares of it: 10% is 0.8 of a lap over 8 laps and 2 over 20. But what a driver can still spend or save near the flag, and how far two plans may part, is laps' worth. So `finaleSpare`, `owesSpare`, `finaleUnder`, `attackAgain`, `reserve`, `callKeeps` and `planLean` hold for a race of `tunedFor` laps (8) and shrink by `forLaps` in a longer one; `owesLift` grows by it. Before that 5% of the cars at Monaco and 8 to 10% at Bern ran dry over 20 laps, all of them on the last 300 to 900 m, and early planners hardly ever won.
- **`thirst` is 0.685 since then,** from 0.665: with hardly a car running dry there was room for it, and it brings the clean race lap at Monaco back into Luke's 120 to 160 s.
- **`paper`:** in the race a lap takes this much more from the battery than the paper lap, which is driven along the middle of the road. A test holds the two together.
- **What is in hand** (`spare`) is counted as a share of what the track makes everyone save, so `most`, `chaseUnder`, `passSpare`, `finaleSpare`, `spendAll`, `finaleUnder`, `yieldSpare`, `callKeeps` and `planLean` mean the same on a track that asks for little saving as on one that asks for a lot. A track never counts as asking for less than `leastSaving`.
- **Full power, always (Luke, December 2026).** Nobody drives on part of the power to save: as in Formula E the cars save by lifting and coasting. Before this the pack drove on half its power and the leader on a fifth, and a race lap took 30% longer than a lap flat out. Now it is about 5 to 8%. The one time a car uses less power is in a train, where the car ahead holds it up and the tow makes up for it.
- **Lift and coast:** a car comes off the power before a braking zone and rolls into it. How far before follows from what is left and what the plan wants left, between `leastLift` (`finaleLift` near the end) and `longestLift` metres.
- **Where it pays:** rolling saves most at the end of a fast straight. So the lift counts in full only before a zone the cars reach at `liftFull` m/s or more, and not at all under `liftFrom`. On paper that costs a third of the lap time that equal lifts everywhere do. Nobody rolls for more than `liftShare` of the road since the last corner.
- **Only at speed:** a car lifts only while it is `liftAbove` of the zone's speed drop above the corner's speed, and only for the next zone. Without that, a lift of 200 m covers the whole gap between two corners, and the field crawled at 45 km/h through the first corners of Tempelhof.
- **Off the line** nobody lifts or saves for `opening` seconds, and everyone may go for a place: see Starts.
- **Regeneration** wins back `regen` of the energy of braking, as far as the motors can take it: `regenPower` kilowatts. At Monaco that is 41% of what the motor puts in. The engine brakes at over 20 m/s² at speed, so only a change of more than 40 m/s² in one step counts as a knock and not as braking.
- **The tow** makes the air thinner behind another car, within `towReach` metres or `towFor` seconds, whichever is longer, and `towWide` metres to the side. Right behind a car the air takes `towSaving` less. That gives speed, because the motor has less to push against, and it saves energy at the same speed. The engine's own `slipstream` stays 0: it raises the speed a car aims for but not its pull, so it does nothing below top speed. With the real motor a tow is worth less pull than before, so `dragArea` 1.1 and `towSaving` 0.7 are on the strong side: with 0.85 and 0.6 a race at Monaco had 3 to 4 lead changes, with these 8 to 9.
- **Plans:** even, early (spends first) and late (saves first). `planLean` says how far they differ halfway, as a share of what the track makes a car save. A late planner saves only `lateLean` (a quarter) of that: the field is so close at the flag that saving pays. With half of it, and contact as rough as it is since version 25, late won 54% of 48 races of 20 laps at Monaco, over Luke's limit of 50%; with a quarter 40%. A smaller `planLean` for both did not help. All of them keep something for the finale. Flat out a lap costs more than an average one, by as much as the track makes the cars save; a lap of the finale is planned at `keep` of the way from an average lap to that. More than a car can burn must not be kept: once the plan did, and the winner came home with 3.5%. A driver passes when it is not too far behind the car in front in what it has over its own plan (`passSpare`), so early planners race at the front and late ones sit in the pack.
- **Form on the day:** each car takes up to `form` more or less from the battery than an average one (0.05 since the real motor; see below), drawn for the race and not known from the grid. Its driver plans with it. A car that is easy on the battery has energy to spare all race long, passes more than it is passed, and can come through from the back. Without it places changed hands all the time but nobody climbed far: 4 winners in 320 came from the back half of the grid. With `form` 0.1 it is 1 in 15 over 1,700 races. Luke first chose about 1 in 10, then said 1 in 15 is fine for now. It is no help for whoever is behind: a thirsty car at the back stays there. What braking wins back is scaled like what the car uses, so `form` 0.05 is 5% a lap and the driver, who lifts for it, knows all of it; scaled one way only it was 8% once braking won back 40%. Since the real motor (2026-12-27) `form` is 0.05, not 0.1 (Luke's choice on a card, with the test for cars that gain from the back marked as not met): in a train every car rolls when the one ahead rolls, so a driver's own lift saves only about 14% in the pack against 30% alone, and with 0.1 the thirstiest cars could not save enough and 8 to 9% of the field ran dry on the last lap. Wins from the back half were already rare at full power; they have not been measured again.
- **Empty:** the car crawls at 8 m/s and anyone may pass it.

## Calls from the team

A team can choose a car's plan before the race (`calls.plan`: even, early or late). Without a choice the driver draws one.

In the race a team gives each car one of three calls, with the command `energy`. No call is the same as hold.

- **Hold:** the driver follows the plan, as every car without a team does. It goes for a pass when it has more in the battery than its plan wants (`passSpare`), and the more it has, the later it comes off the power for it (`spendAll`, down to `passLift` of its lift).
- **Save:** the driver lifts for `callKeeps` of the battery more than the plan wants and stays in the tow: it goes past nobody but a car in trouble. Over the last `keepFor` laps the amount fades to nothing, and in the finale a saver races like everyone else: nothing is worth saving past the flag. `callKeeps` was 0.15: with 0.08 a saver banks as much in five laps, because it keeps the tow, and loses one place instead of two.
- **Attack:** the driver forgets the plan. It lifts for only `attackLift` of what the plan wants, goes for every pass and stays on the power for it. Others let it by (`yieldFrom`). In the finale it goes on for as long as the car has more in hand than its plan: that is what it was saved for. Once that is used up it needs `attackAgain` over its plan before it attacks again, or it would change its mind every moment. A car with nothing in hand has to get home. A short attack can be paid for, a long one can't (Luke, 2026-12-28: attacking all race has to run dry sooner): after `attackFresh` laps of it the driver hardly lifts any more (down to `attackLast`) and the hot battery gives up `attackHeat` more than the car uses, both growing over `attackFades` laps. Laps without attacking cool it down as fast. `attackLift` was 0.1: an attacker with 0.5 gains the same places, because they come from going for every pass and being let by, and uses less.
- **Paying for an attack** (`owes`): a car that has attacked and is behind its plan makes up for it as soon as it is told to hold or save, and in the finale also when it is still told to attack but has nothing in hand. Before this, half of them ran dry on the last lap: the driver wanted to lift for 400 m, but nobody rolls for more than `liftShare` of the road to a corner, so it could not save fast enough. Now it may roll for longer, by `owesLift` times what is missing for each lap that is left, up to `owesMost`. Since races are 20 laps, so may anyone who is behind its plan: early planners were short all through the second half and could not make up for it. In the finale it goes for a pass only when it is less than `owesSpare` short.
- A driver lets a car go that has pulled out beside it with `yieldSpare` more in hand: fighting costs both of them energy.

What the calls are worth over eight laps, on rules version 15: 40 races for each, on the same days, from 5th, 11th and 17th on the grid (120 cars a cell). The place is the average at the flag, give or take 0.6; hold is the car left alone. `npx tsx scripts/calls.ts` measures it again. On version 16, where drivers dive on their own, nothing moved beyond chance at Monaco and Tempelhof (hold, attack 3 then save, save 5 then attack, attack all race: 11.1, 10.9, 9.6, 21.4 and 11.3, 10.3, 10.2, 21.9). Bern and the clockwise lap were not raced again.

| Calls | Monaco | Tempelhof | Clockwise | Bern |
|---|---|---|---|---|
| Hold | 10.8 | 10.8 | 11.3 | 11.5 |
| Attack two laps, then save | 11.2 | 9.8 | 10.5 | 13.3 |
| Attack three laps, then save | 10.9 | 10.4 | 10.7 | 13.6 |
| Attack three laps, then hold | 10.7 | 10.0 | 10.8 | 13.8 |
| Save five laps, then attack | 9.7 | 9.9 | 10.7 | 12.9 |
| Save all race | 11.6 | 10.7 | 11.9 | 14.0 |
| Attack four laps, then save | 13.8 | 11.8 | 11.7 | 16.8 |
| Attack all race | 22.1 | 21.6 | 21.5 | 21.1 |


**Over 20 laps** (version 25, Monaco, 24 races from seed 8001, 72 cars a row, give or take 0.8):

| Calls | Place | Ran dry |
|---|---|---|
| Hold | 11.6 | 0 |
| Save all race | 9.8 | 0 |
| Attack three laps, then save | 10.8 | 1 of 72 |
| Save 16 laps, then attack | 8.7 | 6 of 72 |
| Attack all race | 20.2 | 71 of 72, at 14.4 laps |

Saving all race gains nearly two places: a car that never fights breaks less.

**Contact is as rough as over eight laps (Luke, 2026-12-29: "As rough as today").** Version 24 had it milder, to stay under 40 side-to-side contacts in a longer race: `lean.perSecond` 0.25, `dive.hits` 0.4, `damage.bends` 6. Since version 25 they are 0.5, 0.8 and 5 again, and Luke's limits are 70 side-to-side contacts and 3.5 cars put out (they were 40 and 2). Measured then, races of 20 laps:

| | Races | Side-to-side contacts | Cars put out |
|---|---|---|---|
| Tempelhof | 48 | 26.4 | 0.33 |
| Seoul | 48 | 30.2 | 0.96 |
| Monaco | 48 | 36.6 | 0.62 |
| Bern | 48 | 38.9 | 1.17 |
| Marrakesh | 48 | 48.0 | 1.38 |
| Monaco, Attack Mode | 24 | 58.9 | 2.08 |
| Monaco, car swap | 24 | 61.5 | 1.62 |
| Monaco, pit boost and tire wear | 24 | 61.7 | 1.71 |
| Marrakesh, Attack Mode | 24 | 62.1 | 2.33 |
| Marrakesh, car swap | 24 | 64.4 | 3.00 |

The notes below are from eight laps.

- **Both of Luke's strategies are possible:** attack early and save hard late, or save early and attack hard late. At Monaco and Tempelhof they end between 0.4 places behind and 1.1 ahead of holding. Most of those differences are within what chance does; saving first at Monaco is the clearest gain.
- **At Bern both still cost places:** 1.8 to 2.3 for attacking first, 1.4 for saving first.
- An attacking car is about four places further up after three laps and gives them back while it saves. Of 1,440 cars that attacked for two or three laps before holding or saving, 19 ran dry, all at Bern. On version 14 it was about half of them at Monaco and Tempelhof.
- Attacking all race it is 5th or 6th after six laps, and then the battery is empty: at 6.5 laps at Monaco and Tempelhof and 6.1 at Bern, in 466 of 480 cars. It ends near the back. Before `attackHeat` most of them lasted into the last lap.
- Three laps is about as long as an attack can be: with four, 30 of 120 cars ran dry at Monaco, 24 at Tempelhof, 9 clockwise and 65 at Bern, all on the last lap.
- One car's finish swings by far more than these averages from race to race: the same car on twelve days finished between 3rd and 23rd whatever it was told. So a few races say nothing about a call.
- The test "saving first and attacking later beats holding" (`tests/energy.test.ts`) still counts as not yet met: it has too few races to show a gain of one place. The other teams' drivers only hold for now.

## Orders from the team

The code is `rules/street/orders.ts`.

- **Aggression** (`calls.aggression` before the race, the command `aggression` during it): the only say a team has in how its driver fights. When to dive and when to lean on a car is up to the driver (Luke, 2026-12-28). `clean` takes 25 off the driver's own rating, `hard` adds 25 (`aggression`), `balanced` or nothing leaves it alone. A hard driver tries more passes, dives and leans and pulls out more sharply; it also makes more mistakes. At Monaco (480 cars each): 0.4 dives a race when clean, 0.9 balanced and 1.2 hard, 2.8, 3.5 and 4.2 leans, and 0.5, 0.6 and 0.75 parts bent or broken. On average the finishing place hardly differs: it is a way of racing, not an advantage.
- **Dives** are the driver's own idea: a late move on a car within `near` m, coming up to a heavy corner, by a driver who is out to pass (`attacks`) and not told to save. The chance is `perSecond` for a driver of aggression 75, and goes with the square of the aggression. Never on the teammate, and not on the first lap (until rules version 21 that only held for the run to the line, and 1 to 4 a race came after it). The driver pulls out `pullsOut` m before the braking zone, to the inside if there is room, and goes if it is within `reach` m and beside the other's line. Otherwise it drops the idea, after `waits` seconds or `lost` m at the latest. It brakes later than the corner asks for (`later`). The move sticks with a chance of `sticks`, more for a driver with better racecraft or more aggression (`nerve`), less from further back (`far`): then the other rolls, to give it room. If not, it runs wide to the edge of the road (`loss`), and if it meets the other car on the way (within `touch` m) it bends its nose on it with a chance of `hits`. `judged` m after the corner the event `dive-over` says `gained`, `held` or `cost`, or `off` for a dive that never went in. At Monaco there are about 21 a race; over four in ten gain the place and a quarter cost one or a part. With `perSecond` 0.25 there were 52, and twice as many broken parts.
- **Swap places** (`swap`, to the car in front): let the teammate past. It holds until it is done, called off, or one of them is out or in the pits. It is refused when the teammate is more than `within` seconds back. The car in front drives a little slower than the other (`slower`), but only once nobody is between them, and rolls when it is within `rolls` m. The other goes for the pass anywhere on the lap. `clear` m ahead it is done, and the car that gave way doesn't try to get the place back for `truce` seconds. At Monaco, of 203 orders 152 were done; in four of five of those the car that gave way lost one place or none. In the others more cars of a tight pack came past too, mostly in the first laps, when the field is closest.
- A driver told to let the teammate past, or to save, drops a dive that has not gone in yet. A car that is diving into the corner refuses a swap until it is through.
- **Box** with null gives the decision back to the driver.
- Teammates may lean on each other, except during a swap.

## Series rules

Attack Mode, pit boost and car swaps, in `rules/street/series/`. Each is a switch in the race's setup: `series: { attackMode, pitBoost, carSwap }`. All are off when left out, and then a race is exactly the race without them: no extra draw, no extra state. Pit boost and car swaps together are refused. The numbers are in `series` of the config.

**The leader holds the field together.** With any of the three on, a driver with clean air ahead, who wants to save anyway (`ease`), rolls for up to `leader.rolls` of the road to a corner; without them it is `liftShare` (0.6). While fewer than `leader.pack` cars are within `leader.within` m behind it, it rolls for up to `leader.alone` instead, so that the field closes up. One number for both did not do over 20 laps: with 0.8 a race at Bern put 2.2 to 3.3 cars out, with 0.6 only 4 cars were close at half distance. A leader told to attack doesn't. With Attack Mode it also goes on saving until it has `leaderSpare` over its plan, in place of `most` (0.1): it was soon 0.1 over, then drove its own pace while the others fought over the zone, and got away. At Tempelhof with Attack Mode that took the cars within 5 s of the leader at half distance from about 4 to 7 or 8. Less extra power (30 kW), a shorter boost, or none for the leader did not help. A closer pack saves more in the tow and lifts less, so the batteries (`battery`) are smaller than they were: they bring the lift at Monaco back to 30 m.

**Attack Mode**

- **The zone** lies on the outside of a slow corner, `offLine` m off the racing line, from `before` m ahead of the apex to `after` m past it. The rules pick the corner: slower than `slowest`, wide enough, not beside the pit lane, with no other corner in the `clearBefore` m ahead of it (a car needs that room to move over), and of those the one with the longest run to the next braking zone, where the power is worth most. A track can name its own place with `attackZone` in its data (metres along the lap). `race.state.series.zone` says where it is.
- A car that goes for it decides `decides` m ahead, moves over from `movesOver` m, gives up passing and defending until it is through, and takes the corner `loses` slower. It has to be within `wide` m of the zone's middle, or it has missed it (`attack-mode-missed`), mostly because another car was in the way.
- **With a car beside it** (Luke's second car never got its Attack Mode, 2026-12-28): a car on its way to the zone lets go of the racing line altogether, a car beside it stays `room` m clear of it and doesn't swing across to the inside, and of two that want the zone side by side the one behind drops back by `dropsBack` m/s. Before, racing side by side carried it across the road with the line and past the zone: 54 of 315 tries at Punta del Este, Monaco and Marrakesh, now 4.
- On a short lap the power of the last one may still run as it nears the zone. With less than `renews` seconds to go by then it takes the next one all the same. Where the zone is just after the line (Paris, Hong Kong) a driver makes up its mind at the end of the lap before. It then looks ahead to where it stops on the lap of the zone: in Paris drivers took it on the lap of their stop and left up to 11 s of it in the pit lane.
- It then has `power` kW more for `seconds`. The driver goes for passes as if told to attack, down to `dares` under its plan, but not when told to save. The extra power comes out of the same battery, which is `battery` times the usual size.
- Everyone takes it `uses` times, from lap `fromLap` on. When is a plan (`calls.attackMode`: early, middle or late; drawn when left out). Once its time has come a driver waits up to `waits` laps for a gap behind of `gapBehind` seconds.
- **Live:** the command `attack-mode` with true takes it the next time round, false holds it back, null leaves it to the driver. The driver never throws it away: on the last laps that will do it goes whatever it was told, and the lap of a compulsory stop is not one of those. A driver who comes into the pits at the end of this lap waits a lap, unless told or at its last chance: the pit lane would take half of it. On the way over nobody dives. Under a full course yellow, from the warning on, nobody goes for it; power that is on already runs out.
- 50 kW is Formula E's real step. 75 and 100 kW gave little more passing at Monaco.

**The compulsory stop** (pit boost or car swap)

- One stop for everyone, at the end of a lap. **The team picks the exact lap (Luke, 2026-12-28)**, any one between `opens` and `closes` of the distance: laps 6 to 15 of 20 for a charge, 9 to 11 for a change of cars, which is as far as two equal batteries reach. The plan is `calls.stop`, a lap (or early, middle, late within `drivers`), and the command `stop-lap` moves it live. Drivers without a team's word draw a lap from `drivers`. A lap that a team has picked holds when a yellow makes a stop cheap (`picked`); drivers left to themselves then come in early. The last call counts: `stop-lap` ends an earlier `box`, also in the last metres before the pits. `box` brings a car in for it, `box` false keeps it out, but not past the last lap of the window. Called in before the window opens, a car waits for its first lap, unless what is broken is worth a stop of its own. The battery is planned for the lap of the call, until the call is taken back.
- A stop for repairs within the window is the compulsory stop too, so what is broken waits for the window when that is near (`untilStop`). Before its own lap a driver comes in only when that saves at least `pays` seconds: with a low number, everyone with a bent nose came in on the first lap of the window, and the field was apart by half distance. A car that loses `limps` seconds a lap or more (a puncture, or a broken nose) comes in at the first chance within the window.
- Whoever comes home without it gets `penalty` seconds.
- **Pit boost: three lengths (Luke, 2026-12-28).** A car stands for `seconds` (8, 14 or 20) and gets `gain` of the race's battery: the longer, the more, but the first seconds bring the most. **When it stops matters too: an emptier battery takes more in the same time**, so a charge gains or loses `later` of the battery over a whole race, against a stop in the middle of `drivers` (lap 6 gives 7.5% less than lap 13.5, lap 15 gives 1.5% more; never under `least`). Without this the first lap of the window won by far: alone after its stop, a car laps about 2 s quicker than the pack, which rolls behind its leader. At Tempelhof four cars that stopped on lap 4 came home 5.8th on average, on lap 13 12.3th and on lap 17 16.1th. Now laps 6, 9, 12 and 15 end between 10th and 13th on average at Tempelhof and Monaco (24 and 12 cars each, give or take 1.5 to 2). With `later` 0.25 and a smaller battery, 11% of the cars ran dry: those that had to come in early. The window ends on lap 15, because a later charge can't be used up any more. It is `calls.charge` (short, medium, long; drawn when left out), and the command `charge` changes it until the car is in the pits. The battery can't hold more than full. A car starts with `battery` of the usual one. The cars of a team share a box, so they come in on different laps.
- **Car swap: both cars have the same smaller battery, and the second one starts full, on new tires (Luke, 2026-12-28).** `battery` is its share of the usual one. At 0.55 cars hardly had to lift after the change (65 s lost over 30 laps at Monaco); at 0.5 it is 133 s, as in a race without stops, and 5 to 8 cars are within 5 s of the leader again at three quarters. In a short race with an odd number of laps, where one car does well over half of them, both batteries are larger. A driver plans to reach the stop with `margin` laps to spare: with 0.2 one car in five that meant to stop on lap 11 had to come in on lap 10, with 0.55 it is 3 to 11 in a hundred. Two equal batteries need two halves of about the same length, so drivers stop just after half distance (`drivers`: lap 11 of 20). On lap 10 the leader was in the pits at half distance, and only 3 cars were within 5 s. A team that stops early has more to use on each lap before the stop and less after it. A car stands for `stand` seconds. A driver plans its first car to the stop and its second from there to the flag; what is left in the first is lost. In the first it keeps `margin` of a lap in hand, or a car that has fought rolls the last metres to the pits. Nobody goes for a lap that is further than a battery reaches with all the saving there is without `enough` times what that lap takes at the very least: such a car comes in a lap earlier. The second car is whole, whatever became of the first. Teammates may change on the same lap, one behind the other.
- `chaseTo`: with a compulsory stop cars get far apart, and a driver who sees no car within that many metres ahead drives its plan instead of chasing.
- **Why drivers wait for half distance.** A stop takes 40 to 60 s with the lane, so while the field stops it is far apart, and Luke wants 6 cars within 5 s of the leader at half distance in every race (2026-12-28). A team can stop earlier; the other drivers don't, unless something is broken. The field does not fully close up after the stops. Tried without success: a shorter stand (6 s), batteries of other sizes, everyone on the same lap, and a window of one lap.

## Qualifying

Groups, then a shootout (CLAUDE.md, Default). The code is `rules/street/qualifying.ts`, the numbers are `qualifying` in the config.

- The field is drawn into `groups` groups from the event's seed. Later that can be championship order.
- Every session is an ordinary race of the engine with the plug-in `qualifying`. The cars begin in the pit lane, each in a box, the first to leave nearest the exit. They drive to the pit exit and line up behind its line (the end of the speed limit): the first `lineAt` m before it, the others `lineGap` m apart. When all stand there (or after `lineWithin` seconds) the exit opens: `green` seconds later the first is sent out and the others follow `gap` seconds apart, each moving up a place. Then comes the out lap to the line and one timed lap from the line to the line, flat out. No energy is counted, nobody comes back in, and no calls are taken. A mistake costs the lap its time; a car that breaks down sets none.
- Where the pit lane ends less than `runUp` m before the line (Hong Kong, São Paulo), a car would cross it too slowly, so it drives a whole lap first.
- The engine puts every car on the grid; the rules move it into its box before the first step. A track without a pit lane and boxes keeps the old way: the cars wait on the grid and leave `gap` seconds apart.
- A car that breaks down in the pit lane no longer counts for the line. If it stands in the lane, the marshals push it to the side where the boxes are at `push` m/s, and the cars behind wait until it is out of the way.
- Events for a page: `out` as a car is sent out of the pit lane, `lap-start` as its timed lap begins, `lap-time` with the lap.
- A car on its out lap lets one on its timed lap by.
- The `shootout` quickest cars of all groups run once more in one session, `shootoutGap` seconds apart, the quickest last.
- The grid: the shootout's cars by their shootout lap, then the rest by their group lap. A car without a lap goes behind those with one. With fewer than two laps set there is no shootout.
- `nextSession` gives one session after the other for a page to show, and `qualify` runs it all without a picture. `timedStandings` gives the order at any moment.

How long it takes to watch: 22 minutes at Monaco (each group 4.4, the shootout 4.9), 18 at Bern, 17 at Tempelhof; the 11 ePrix circuits take 15 to 22. Lining up takes about 20 seconds of each session. Luke keeps the four groups; the broadcast view has speeds and a skip. `npm run drama` still races on the stand-in grid, in the order of the drivers' ratings.

## Racing in a pack

The rules only ever take a car off the power. They never slow it harder than rolling does; only a corner or a car right ahead makes it brake. A test holds them to that.

| Numbers | What they do |
|---|---|
| `ease`, `most` | The leader has no tow, so it plans to save, rolls earlier and lets others come past, unless it has more than `most` to spare. Nobody wants to lead: that is what keeps the pack together |
| `chase`, `losing`, `chaseUnder` | A driver more than `losing` metres back spends more to get the tow back, until it is `chaseUnder` behind its plan. That limit was `most` at first, which is the leader's and far too tight: a break in the pack then stayed open |
| `finale` | For this many laps before the flag everyone races with what is left and nobody has to lift (`finaleLift`). `finaleSpare` is `passSpare` for these laps |
| `trainGap`, `closing`, `chain` | How close a car follows (seconds), how gently it closes in, and from how near it rolls when the car ahead rolls. Held up like that it uses less power, and the tow keeps its pace |
| `trainRoom`, `opens` | At low speed `trainGap` is only a few metres. So the gap is never planned under `trainRoom` metres, and a driver who is closer drops back by `opens`. A driver queues only behind the next car in its own lane: a car in another lane is one to race (see Side by side). `vehicle.followGap` is the engine's own distance and has to allow it |
| `passFrom`, `passDrop` | A pass starts at most `passFrom` metres before a corner that takes `passDrop` m/s of speed or more |
| `passSpare` | Before the finale only a driver with more than this over its own plan goes for a pass. It is 0: a pass costs energy, so a driver behind its plan stays in the tow |
| `passLift`, `attackGap` | A car that passes, or is within `attackGap` metres and about to, lifts only this share of what its battery needs. It stays on the power while the others roll, and that is where most passes are made |
| `spendAll`, `finaleUnder` | How much later a driver comes off the power for a pass: with nothing over its plan it lifts as always and passes with the tow alone, with `spendAll` over it lifts for only `passLift` of that. In the finale it may end `finaleUnder` short. Without this a third of the field ran dry |
| `yieldBeside`, `yieldSpare`, `yieldFrom` | A driver rolls for a car that has pulled out beside it (within `yieldBeside` m) with `yieldSpare` more over its plan. Before this, 95 of 100 passing moves were squeezed out at the corner whatever the energy. A car told to attack is let by from `yieldFrom` m. Letting everyone by from that far broke the pack |
| `overtakeAttemptPerSecond` | The engine starts a pass by chance, and only from under 20 m. At 0.6 the chance came seconds after the car had closed in, too late for the corner |

**Cars close to the leader.** In single file the cars are 0.6 to 0.8 s apart: that is the 6 m they keep in the slowest corner, and they keep that time on the straights. So at best seven or eight cars are within 5 s, and every break in the line costs some. The eight that the old driving had came from a leader crawling with the pack two wide behind it. Luke chose full power and a target of 6 (December 2026). What opened the breaks, counted among the first nine cars: driver mistakes (about five a race) and cars that had attacked until they were short of energy. So `mistakeRate` is 0.002 (was 0.01), `mistakeSpeedLoss` 0.1 (was 0.15). Samples under 100 races swing this number by about one car. In races of eight laps the field spreads with the distance, so Luke had the cars counted at half distance instead of three quarters (2026-12-27), with the target still 6. Over 100 races there: Bern 7.9, clockwise 6.8, Tempelhof 6.1, Monaco 5.6. Luke wanted Monaco at 6 before anything merged: with half the mistakes and a leader that eases off more (`ease` 0.4, was 0.3) it is 6.4 over 200 races, Bern 9.2, Tempelhof 7.0, clockwise 7.8.

**Wins from the back half of the grid** are rare: 5 in 500 races at five laps, and 0 to 8% by layout at eight laps (60 races each). It is not the car's form: a car in 16th that needs a fifth less energy, or one with clearly more pull at speed, gains about one place a lap and comes home with energy it could not burn. At near full pace there is no faster to go, and a train lets one car past per braking zone. Not solved: longer races helped a little (Luke chose eight laps).

## Starts and racing side by side

Luke, 2026-12-27: the field must not jump into single file off the grid. Cars should get away differently and battle for position. Until then the rules folded the two columns of the grid into one line 1.5 s after the lights (`launch`, now gone), and nobody could pass for 12 s: ten seconds in, no car had another beside it and two of 24 had changed places.

- **Different starts** are the engine's: each driver draws a reaction time and a launch, better with a higher `starts` rating, and sometimes wheelspin, a stall or a jump start. `knobs.reactionSpread` and `knobs.launchSpread` say how far they differ. Four seconds after the lights a car with a clear road has made 52 m with an average start and 56 m with one of the best in ten (`reactionSpread` 0.3, `launchSpread` 0.25; with 0.25 and 0.1 it was 57 and 59 m). One start in ten is poor, mostly wheelspin, and costs 13 m or more, about three car lengths; a stall costs 40 m. Those differences were always drawn, but the fold into one line hid them.
- **Off the grid everyone races.** For `opening` seconds nobody queues, anyone may pull out for the car ahead, and nobody rolls for another car. The columns run side by side into the first corners and the corners sort them out.
- **Side by side** (`rules/street/battle.ts`, after Parc Fermé's `rules/openwheel/battles.ts`, numbers in `battle`): two cars within `alongside` metres along the road and at least `across` apart across it are racing each other. Each keeps to its own part of the road, `room` metres for every lane taken beside it (two cars nose to tail are one lane), and drives its line inside that part, right through the bend. Before this the car on the racing line squeezed the other out at the corner.
- **Who comes out ahead:** the inside of a bend is the shorter way round but the tighter one (`tighter`), and a driver takes one bend a little better than the next (`nerve`, less for a consistent driver). Together they change a car's speed in the bend by no more than `cornerLeast` to `cornerMost`, 0.85 to 1.15, and the test holds those two numbers as well. That is the only speed the rules take off in a corner, and the test "the rules never slow a car harder than rolling does" allows for exactly that.
- **Backing out:** a driver more than `beaten` metres behind the other when the braking starts, and not gaining on it (`gaining` m/s), comes off the power and tucks in.
- **Answering:** a driver who has just lost a battle pulls out again on the next straight if it would go for a pass anyway, for `answerFor` seconds and from `answerFrom` metres.
- A driver queues behind the next car in its own lane, and rolls when that one rolls. The next car up the road in another lane is not its business. With a car beside it a driver counts as attacking: it lifts as late as its battery allows.
- A driver told to save does not fight: after the opening it lifts as its battery wants with a car beside it, where any other driver lifts as late as it can. It does not roll for that car. A first version did, and saving five laps then cost 2.4 places against holding at Monaco and 4.4 at Tempelhof (40 races); without the roll it is 2.3 ahead and 2.1 behind, each about one place either way. At Tempelhof 13 of 40 such cars ran dry in the last lap (6 before this version): to look at in milestone 3.
- A driver with `yieldSpare` less in hand still rolls for the car beside it, as before, and a lean may now start in any battle, not only in a passing move.

`npm run drama` counts the cars side by side and out of their grid place 10 s after the lights, and the cars side by side from the second lap on. They have no targets yet.

`version` in `rules/street/index.ts` goes up whenever the same race would come out differently.

## Leaning on a car

- A driver whose pass is stuck, alongside but still behind and not the faster of the two, may lean on the other car (`perSecond`, more for aggressive drivers). A pass that works by itself needs no push.
- The bodies push until they have touched for `touch` seconds. Then it is decided: the other car is knocked off its line (`works`, more against a driver with less racecraft), or the push comes back (`backfires`), sometimes into the wall, which bends a front wheel cover (`wall`). Otherwise they race on side by side.
- What the push does to the car that loses is under Slides.
- `settle` seconds after it began, the event `lean-over` says how it ended: `gained`, `cost` or `held`. That is what `npm run drama` counts.
- **Does the push help?** `npm run drama` runs every second race again without it: the tries start the same way, but nobody pushes. The push has to gain the place clearly more often than that. `cost` counts a place lost to any car within `settle` seconds, so some of it happens without a push too; the same rerun shows how much.

## Slides

What losing a lean and a driver's mistake do to a car (`rules/street/slides.ts`, numbers in `slides`). Luke, 2026-12-27: the angle matches the hit, a big hit kicks the tail out and the driver has to catch it, and some of those end in a spin or in the wall.

- **How hard** a lean is, is how fast the two came together across the road before it was decided, each measured against the road where it is (two cars side by side round a bend point in different directions, and that is not a hit): `soft` m/s (1 in 10 is softer) to `hard` (1 in 10 is harder).
- A lean moves the car `metres` across and gives a twitch of `twitch` rad. Towards `hard` that grows to `metresHard` and `bigFrom`. From `hard` on it is a big slide: `bigFrom` to `bigTo` rad, of which about three quarters shows, and the event `slide`.
- **Caught or not:** a big slide is lost with a chance of `lost`, less for a driver with good racecraft and consistency. After `losesAfter` seconds the car spins (`spinFrom` to `spinTo` rad/s) and goes on outwards at `outward` m/s, often into the wall. There it bends the part it hits with, or breaks it off (`wallBreaks`). The spin has the note `lean`, the wall the event `barrier`.
- **The wall:** a sliding car stays far enough from it for its tail, and the tail goes out no further than there is road beside it, but always `atWall` rad. So about one big hit in four, right beside the wall, shows only a small angle.
- **It shows at once.** The tail is out most about 0.3 s after the push, and the car loses its speed only from `slowsAfter` seconds on. Then the driver brakes to catch it, for `lean.knock` seconds and as hard as before: in the middle of the field from about 95 to 45 km/h. That is what a won lean is worth. When it cost less, there were 15 to 30% more leans and a fifth fewer overtakes. Before, the angle peaked after 0.9 s, when half of the other cars had gone.
- **A mistake** is still the engine's draw as a car comes to a corner (`knobs.mistakeRate`). It takes `knobs.mistakeSpeedLoss` or less off the speed the corner allows. Before, the engine took that off the car's own speed again in every step, and most cars almost stopped. In half of them (`mistakeTail`) the tail steps out in the bend, `mistakeAfter` seconds later, by `mistakeFrom` to `mistakeTo` rad. In the others the car runs wide from the middle of the corner on, until it is `near` the edge of the road (after `wideFor` seconds at the most), and twitches as it is pulled back. Nobody spins of a mistake.
- In qualifying `qualifying.mistakeRate` is higher: about one timed lap in six has a mistake, which costs 0.3 to 0.4 s on average and up to about 1 s.
- The angle is the engine's own snap, so the front wheels steer against it. The engine's drawn angle for a mistake, 14 degrees whatever happened, is no longer used.

**Pulling out for a pass** (`pullOut` in `battle.ts`): out of a corner the racing line runs across the road, and the engine lets go of it in 0.2 s, which turned the nose by up to 24 degrees at once. Now about one driver in three does that (`battle.flicks`, more for aggressive ones). The others first start to move over and let go of the line from `pullHold` of the time on, `pullOut` seconds in all. Neither costs speed, nor overtakes: 188.0 a race at Bern, and 188.1 when everyone flicks (24 races).

## Contact and damage

- Rubbing side by side costs a little time and breaks nothing. A hard hit bends a part or breaks it off: from `bends`, `breaks` and `retires` m/s of force. The car that runs into the other takes the full force, the other `victim` of it, and wheel covers only `side` of it.
- Six parts: `nose`, `coverFL`, `coverFR`, `coverRL`, `coverRR`, `tail`. Each is whole, bent or broken off, and slows the car (`slows`) until it is repaired. `tail` is the whole back: wing, fins or bridge, whatever the chassis has.
- For the picture, the channel `damage` holds two bits a part in that order, the nose lowest, and above them one bit for each bent wheel hub. The event `damage` names the part and its new level.

| | Bent: speed lost, repair | Broken off: speed lost, repair |
|---|---|---|
| Nose | 2%, 4 s | 9%, 8 s |
| Wheel cover | 0.8%, 2 s | 2.5%, 4 s |
| Tail | 1.5%, 5 s | 6.5%, 10 s |
| Puncture | | 16%, 3 s (`tire`) |
| Wheel hub (only with tire wear on) | nothing, 4 s (`hub`), and a likelier puncture | |

## Repairs in the pits

- Repairs take time (Luke). A stop costs the drive through at 60 km/h (`speed`), `stand` seconds, and the seconds in the table for everything that is broken.
- Drivers come in when the damage would cost more until the flag than the stop does (`choice` in `pits.ts`). What it costs a lap is worked out for each track by driving a slower car round it on paper: in corners damage matters, where the car is short of power it hardly does. That car brakes as late as a whole one, and lifts only as much as its battery asks for: it takes less out of the corners, so it has less to save. Without those two the paper said 42 s where the race said 32 (Tempelhof clockwise, nose and tail broken, five laps). What a stop loses is worked out the same way (`pitLoss`), because the pit lanes differ: Bern's costs about twice what the others do. In a full field a repaired car catches up part of that, because the pack ahead drives to save energy: `wonBack`, measured in 1,680 races of 24 cars at Monaco, Bern and Tempelhof, each run with and without the stop. A test holds the choice against the real race time.
- Measured in races of five laps, not yet again at eight: a stop for a puncture pays while about two laps are left. At Monaco a broken nose pays on the first lap, at Tempelhof just about. At Bern one broken part hardly ever does. Bent parts and wheel covers alone never do. The live call `box` brings a car in, or with `false` keeps it out.
- One box a team. The second car waits behind the first.
- A car that brakes too late for its box is repaired where it stops, a few metres on.

## Conditions

Three things a race can be asked for in `setup.conditions` (or `conditions` in an `EventSetup`), each on its own: `yellows`, `rain` and `wear`. They live in `rules/street/conditions/`, their numbers in the block `conditions`. Left out, a race is exactly the one it would be without them, and a test holds that. What they draw comes from streams of their own, so the same seed keeps its grid, its plans and its form. Qualifying is always dry and without yellows. Measure them with `npm run drama -- --yellows --rain showers --wear`.

**Full course yellow.** When a car stops on the track the marshals call one. When a nose or a tail breaks off they do so in `debris` of the cases: with 0.15 seven races in ten had a yellow. A car that stops in the pits needs none.

| Numbers | What they do |
|---|---|
| `reacts`, `counts` | Seconds until it is called, and then seconds of warning before it holds |
| `speed`, `slows` | The speed for everyone (13.9 m/s is Formula E's 50 km/h), and how hard they slow for it (m/s²). They come down during the warning, together. When they only slowed once it held, a queue in a corner was at 50 km/h while the cars behind it were still braking for the corner's own speed, and ran into it |
| `lasts`, `ends` | How long it holds, and how long before the green it is announced. Another incident makes it longer, also when the green was already announced |
| `lastLaps` | None is called any more when the leader is in the last lap: a race is won at speed |
| `greenBase`, `greenSpread` | How long a driver takes to react to the green. Good starters are quicker |
| `holds`, `gives` | Nobody passes. A car that has come beside or past one that was ahead of it, up to `holds` metres, drives at `gives` of that car's speed until the order is right. Dives and leans under way are over |

Gaps in metres stay about as they are, so a gap in seconds grows and nobody loses a lead. A lap under a yellow takes almost nothing from the battery, so everyone has more for the rest and lifts less. Going to the pits is allowed, but in the pit lane and on the way out a car is no faster than the others, or a stop would win it places. On a track where the pit lane is the shorter way, like Tempelhof, it also waits for the cars that were ahead of it (at `waits` of their speed). It joins the line where it comes out. A stop costs less time than while the others race, and drivers know it: see Stops under a yellow.

**Safety car.** With `safetyCar` as well as `yellows`, one comes out for `share` of the cars that stop, as long as the leader has more than `lastLaps` laps to go. It takes away every lead. The warning is that of a yellow.

| Numbers | What they do |
|---|---|
| `ahead` | It joins this far ahead of the leader (m), from a marshals' post. From the pits it could take the leader most of a slow lap to reach it |
| `speed`, `gap` | How fast it drives, and how far behind it the leader stays. It waits for a leader who has fallen back in a slow corner |
| `catches`, `slows`, `queue` | The others close up at no more than `catches` m/s, brake gently (m/s²) and keep `queue` metres. At 32 behind a safety car doing 20, stragglers were still 100 to 500 m back after 110 s; 42 and 16 do it in 45 to 90 |
| `closedUp`, `longest` | It goes in once the track is clear and no gap is over `closedUp` metres, or after `longest` seconds. Never before the track is clear |
| `ends`, `leaves` | Its lamps go out this many seconds before the green, and it drives away |

It isn't a car of the engine's, only a place and a speed in the race's state, so the engine needed no change. The field queues with the same rules as under a yellow: no passing.

The end of the pit lane is shut from when it leads the field until the last car of the line has gone by, also when it goes green meanwhile. So a stop puts a car at the back of the line, on every track. Without that a leader who stopped at Tempelhof, where the pit lane is a short cut, came out ahead of the safety car and lost nothing.

**Rain.** `dry`, `showers`, `wet`, or `any`, which stays dry in `dryShare` of the races and is a shower in `showersShare` of the others. A shower comes and goes, or has just stopped at the start; a wet race never dries. The plan is drawn by share of the leader's race.

| Numbers | What they do |
|---|---|
| `soak`, `dries` | The road gets wet in about `soak` seconds and takes `dries` seconds from soaked to dry |
| `grip`, `steps` | The share of the dry grip for each amount of water, taken in steps. There is one tire for all weather, as in Formula E, so nobody has to stop. With 0.7 on a soaked road (now 0.76) there was far less passing |
| `wheelspin` | How much likelier a poor start is on a wet road |
| `maps` | The energy a lap takes is worked out for this many amounts of water, and mixed in between |
| `lessEnergy` | A race that is wet all the way gets a smaller battery, by this share of what a wet lap saves. Corners are slower in the wet, so braking and pulling away take less. With a full battery nobody has to save, and then nobody passes. At 1 the battery is good for as many laps flat out as in the dry: that costs Monaco 121 s of lifting over a full race instead of 113, but there were fewer passes on every track and about one car fewer close to the leader (48 races each). A shower takes nothing off: nobody knew |
| `owes` | In such a race a driver who falls short of the plan rolls this many times as much further for it (see `owesLift`). Lifting saves less on a wet road, and a driver of a thirsty car fell a little further behind every lap and made up for it only at the end: 6 to 7% of the cars ran dry within sight of the flag at Bern and Marrakesh |
| `drift`, `reportEvery` | Teams get a forecast lap by lap. It is right about now, and up to `drift` too early or too late about later |

A wet road makes a mistake turn into a spin more often: the engine does that under 0.8 of the grip.

A corner is as good to roll into on a wet road as on a dry one (`worth` of a zone, in `mapEnergy`). Drivers judge that by the speed they arrive at, and in the wet they arrive slower everywhere. So they hardly lifted for the slower corners, and at Monaco they were off the power for 30 m before braking, against 53 m in the dry.

**Tire wear.** At 1 a set is worn out, which an average driver reaches at the flag, whatever the distance. A worn set takes `loses` of the speed in the corners. An attack wears it `attack` times as fast, saving `save` times, racing side by side or going for a pass `fights` times. A steady driver is easier on it (`consistency`), a wet road too (`wet`), and a slide leaves a `flatSpot`.

**Fresh tires.** Every stop puts on a new set: for repairs, for a charge, or with the second car. It takes `change` seconds at least, and the car is mended or charged meanwhile, so a charge takes no longer for it. Drivers count the tires in when they decide about a stop (`choice` in `pits.ts`): both sets wear alike from there on, so the old ones stay behind by what they are worn now. On its own that is up to a second and a half a lap, hardly ever worth a stop while the others race (at eight laps; the longer the race, the more a new set brings).

**Punctures.** With tire wear on, tires can go flat (Luke: the danger starts before a tire is worn out, some of it is bad luck, and a bent wheel hub adds to it). It is in `punctures.ts`. The numbers are Claude's.

| Numbers | What they do |
|---|---|
| `luck` | The danger over a whole race on tires that stay fresh |
| `from`, `worn` | From this wear on, danger is added, and it grows with the square of the wear: at 1 it is `worn` over a whole race, at 1.3 three times that |
| `hub` | Each bent hub adds this many times the danger |
| `bends` | The chance that a knock which bends a wheel cover, or breaks it off, bends the hub behind it too |

- An average set, worn out at the flag, has a chance of 7% to go flat, one driven hard that gets to 1.3 has 21%. With a bent hub from half distance on, an average set has 32%.
- Like the wear it goes by share of the race, so a race has about as many over 8 laps as over 20. Over 20 laps the danger starts to grow about lap 12.
- The luck of a set is drawn when it goes on (`drawn`, by car and stop). The same driving always ends the same, and nothing is drawn from `race.rng`.
- A puncture is the engine's: 16% of the speed, repaired in the box. The engine's own, from hits and at random, are still there, also with tire wear off.
- A bent hub costs no speed and takes `damage.hub` seconds in the box. It is made only with tire wear on: without it a hub would do nothing.
- When drivers decide about a stop they count what a bent hub adds to the danger, times what a puncture costs (`punctureCosts` in `pits.ts`). The danger of worn tires is left to them as a risk. When they counted it too, more of them stopped, and at 20 laps one car fewer was within 5 s of the leader at half distance (Seoul, 96 races: 5.8 to 4.8).

**Stops under a yellow.** `stopUnderYellow` in `yellow.ts` says what a stop costs a driver who comes to the pits now. Raced in 71 pairs at Monaco, Tempelhof and Bern: the same race with and without a stop, by a car that was 300 to 450 m from the pits when the marshals called.

| A stop, in seconds of racing | Standing 2 s | Standing 10 s | Places lost |
|---|---|---|---|
| Full course yellow, raced | 3.0, 1.4, 8.8 | 7.3, 8.8, 14.1 | 3 to 11 |
| The driver's sum | 5.4, 5.0, 8.8 | 11.6, 11.4, 14.4 | |
| Safety car, raced | 9.8, 7.8, 6.7 | 9.8, 11.0, 7.8 | 8 to 10 |
| The driver's sum | 7.5, 7.8, 11.0 | 9.6, 11.0, 12.0 | |

- Give or take 2 s each. The usual sums (`pitLoss`, the standing, less `wonBack`) are 11.5, 9.7 and 14.8 s, and 6.4 s more with the longer stand.
- What falls after the green costs what it always does, so it only pays near the pits. Nobody is told how long a yellow lasts: a driver reckons with the middle of `lasts`, or `usual` seconds behind a safety car, until the end is announced. `halts` are the seconds that stopping and pulling away take.
- Behind a safety car a stop costs every place, `place` seconds for each. So it is dear for the leader and nearly free for the last car.
- The compulsory stop is made a lap early, on any lap of the window, when that saves more than `pit.early` seconds. The call to stay out still holds. Every driver who thinks of stopping under a yellow counts what will be left of a teammate's stop on arrival, also for repairs and tires, and compares that with a stop on another lap without a wait. For a change of cars there is room for two.
- A driver who has just decided to go round again when the yellow is called thinks again, up to half of `lineUpAt` before the pits.

## Walls

There is no run-off: the road's edge is the wall, at Monaco because it is there, and at Tempelhof although the walls stand further out in places. Cars rarely touch it. It can change later without touching the rest of the rules.

## Leaning needed an engine change

Checked on engine v0.5.0 with two cars side by side. After the rules have had their say, the engine keeps every car at a set distance from the one beside it: 0.6 m for a clean driver, 0.3 m for a balanced one. A balanced driver told to lean never touched the other car in 5 seconds. With elbows out the other car moved over by itself at about 0.35 m/s, again without a touch. The rules can't get round that.

The change is in engine v0.6.0: a rule may name one car to lean on, and the engine then leaves that pair alone.
