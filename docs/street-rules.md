# The street rules

How `rules/street/` races, for whoever tunes it. The numbers are in `config/street.json`. `npm run drama` measures them.

## Energy

- **The battery** holds `budget` times what the race costs flat out. Nobody can drive flat out to the flag. The rules work out the cost of a lap at the start, by driving one car round the track on paper, so another track needs no new numbers.
- **Lift and coast:** a car comes off the power before a braking zone and rolls into it. How far before follows from what is left and what the plan wants left, between `leastLift` (`finaleLift` near the end) and `longestLift` metres.
- **Regeneration** wins back `regen` of the energy of braking, up to `regenMost` m/s² of it.
- **The tow** makes the air thinner behind another car (`towSaving`, within `towReach` metres). It saves energy and gives no speed: the engine's own `slipstream` is 0, because its push hid the lifting.
- **Plans:** even, early (spends first) and late (saves first). `planLean` says how far they differ halfway. All of them keep something for the finale, whose laps cost `keep` times an average one. A driver passes when it is further ahead of its own plan than the car in front, so early planners race at the front and late ones sit in the pack.
- **Empty:** the car crawls at 8 m/s and anyone may pass it.

## Racing in a pack

The rules only ever take a car off the power. They never slow it harder than rolling does; only a corner or a car right ahead makes it brake. A test holds them to that.

| Numbers | What they do |
|---|---|
| `power`, `leadPower` | The share of its power a car uses in the pack and in front. All of it goes to passing and the start. The difference is what makes a pass work. `powerGain` adds some for a driver who is ahead of the plan, down to `leastPower` for one behind it |
| `ease`, `most` | The leader has no tow, so it plans to save and lets others come past, unless it has more than `most` to spare |
| `chase`, `losing` | A driver more than `losing` metres back spends more to get the tow back |
| `finale` | For this many laps before the flag everyone races with what is left: from `finalePower` up, more in a tow (`finaleTow`) and with energy saved (`finaleGain`). `finaleSpare` is `passSpare` for these laps |
| `trainGap`, `closing`, `chain` | How close a car follows (seconds), how gently it closes in, and from how near it rolls when the car ahead rolls |
| `passFrom`, `passDrop` | A pass starts at most `passFrom` metres before a corner that takes `passDrop` m/s of speed or more |
| `passSpare` | Before the finale only a driver this much further ahead of its plan than the other goes past |
| `passLift`, `attackGap` | A car that passes, or is within `attackGap` metres and about to, lifts only this share of what its battery needs. It stays on the power while the others roll |

`version` in `rules/street/index.ts` goes up whenever the same race would come out differently.

## Leaning needed an engine change

Checked on engine v0.5.0 with two cars side by side. After the rules have had their say, the engine keeps every car at a set distance from the one beside it: 0.6 m for a clean driver, 0.3 m for a balanced one. A balanced driver told to lean never touched the other car in 5 seconds. With elbows out the other car moved over by itself at about 0.35 m/s, again without a touch. The rules can't get round that.

The change is in engine v0.6.0: a rule may name one car to lean on, and the engine then leaves that pair alone.
