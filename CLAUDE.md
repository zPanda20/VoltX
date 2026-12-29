# VoltX

Read this first, then your lane in `docs/DIVISION_OF_WORK.md` and the working rules in `docs/ORGANIZATION.md`.

**Decided** = Luke settled it; ask before changing it. **Default** = a suggestion to build with; Luke can overrule it.

## The game

A browser racing manager for quick, small electric single-seaters on tight street circuits. The racing should feel like a peloton: lift and coast, lots of overtaking, leaning on each other and contact. You run a team of two: set a plan, then make live calls. Spectators just watch.

## Decided

| Topic | Decision |
|---|---|
| Home | A separate game first. Later one of the series in Motorsport World (`zPanda20/Motorsport-World`), still called VoltX. |
| Player | Runs a **team of two**: plan plus live calls, including letting one car past. Spectator mode is watch only. |
| Car | Single-seater with covered wheels, original shape, in the spirit of Formula E's Gen2. |
| Feel | Formula E's first several seasons: tight city tracks. |
| Grid | 24 cars. The garage can hold many more. |
| Season | **12 rounds: six circuits, double-headers.** |
| Series rules | Car swaps, pit boost (charging) and Attack Mode can each be turned on or off. |
| Conditions | Full course yellow or safety car, rain and tire wear are all in the first playable version. |
| Not in the first version | Online multiplayer. Money and car upgrades. |
| Names | Mix of real and fictional, as in RallyX. Real names and sponsors stay when it joins Motorsport World. |
| Chassis | Spark, Lola, Dallara. Same size, similar design, clearly distinct. |
| Powertrain makes | Renault, Audi, Jaguar, DS, Mahindra, NIO, Venturi, BMW, Dragon (real); Arclight, Norrsken, Cobre (fictional). One team each. |
| Garage only | Porsche, Nissan, Mercedes, Maserati, BYD, Lotus. In a season they can take a team's place, between seasons. The player can then also pick another chassis for their own team. |
| Tracks | Mix of real and invented. |

## Defaults

- Races of 20 laps (Luke): 22 to 32 minutes, by track. Qualifying: groups, then a shootout.
- Points: 25-18-15-12-10-8-6-4-2-1, plus 3 for pole and 1 for fastest lap (top 10 only).
- Laptop browser first, phone later. GitHub Pages build. No server.
- Fictional drivers. Real oil brands.
- Real circuits: short Formula E Monaco, Battersea Park, Long Beach, **until Luke sends his favorite FE tracks**. Three invented circuits are pitched in the project and picked by Luke.
- Circuits: about 2 to 3 km, walls close, at least 24 grid slots, 2 or 3 straights into wide heavy braking zones on invented ones.
- Chassis shapes, all original: Spark is the arrow (slim pointed nose, flowing wheel covers); Lola the bruiser (wide blunt nose, boxy side pods, one big rear wing); Dallara the delta (split nose, twin tail fins, rear covers joined by a bridge). **Luke sends references before anything is sketched or modeled.**
- A team is a chassis plus a powertrain make. Chassis race on equal pace.
- Car swaps and pit boost are not both on in the same race.

## Racing rules

**Energy.** Flat-out can't reach the flag. A tow saves energy, so leading costs more. Lift and coast saves energy and must be visible before braking zones. Tune the budget for each mix of the three switches.

**Live calls, per car.** Save / Stick to plan / Attack. Aggression (clean, balanced, elbows out): the driver decides when to lean on a car or dive. Arm Attack Mode. Box (swap, boost or tires). Swap places (team order). A missed call falls back to the plan and the AI.

**Plan before the race.** Energy plan, aggression, Attack Mode timing, when to stop.

**Contact.** Side knocks are normal and cost a little time or line. Damage and spins come from hard hits, mostly nose to tail. Walls punish a badly judged lean.

**Attack Mode** is a zone off the racing line: short power boost, costs time or places to collect.

## Code

- TypeScript and Vite, like RallyX-manager.
- Engine: `zPanda20/race-manager-3d-engine`, pinned to a tag (start at `v0.5.0`). Read its `docs/API.md` first.
- All series rules are one `RulesPlugin` in `rules/street/`. It imports only the engine and its own config, so Motorsport World can take it as is.
- Deterministic: `race.rng` and `dmath` only, never `Math.random`. Live calls are engine commands.
- Drivers, contracts, makes and oil partners come from `race-manager-3d-engine/market`.
- Before any PR: `npm run typecheck`, `npm test`, `npm run build`.

### Known engine limits (v0.5.0)

- Tow speed applies only on straights, 4 to 22 m behind. Energy saved in a tow is ours to work out in the rules.
- No safety car to queue behind. The rules have one of their own (`rules/street/conditions/safetyCar.ts`): a place and a speed that the leader follows.
- The engine manages spacing after rules set their target, so leaning may need an engine change. **Check this first.**

## Brands

- Maker names, badges and colors live in `data/makes.json`, each real one with a stand-in. One setting swaps them all.
- No real name in code, model node names or track data.
- A livery may carry its maker's badge and name, and is then worn only with the real names; otherwise the game adds badges. A livery built around a real brand needs a fictional version.
- Liveries belong to the team's seat. Helmets belong to the driver.

| Real | Stand-in | Real | Stand-in |
|---|---|---|---|
| Spark | Cinder | Venturi | Larvotto |
| Lola | Huntley | BMW | Isarwerk |
| Dallara | Vireo | Porsche | Solitude |
| Renault | Aurelle* | Nissan | Hayabane* |
| Audi | Eisenwald* | Mercedes | Neckar |
| Jaguar | Ashcombe* | Maserati | Valdoro* |
| DS | Orsay | BYD | Haiyan |
| Mahindra | Vayu | Lotus | Thornby |
| NIO | Yunfeng | Dragon | Wyvern |

\* Already a marque in `zPanda20/Low-Poly-Car-Gen`; reuse its colors. Stand-ins are Default and not trademark checked.

## Car model

- Nodes `Body`, `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`. Meters, +Y up, front +Z, origin on the ground under the center.
- About 4.8 x 1.75 m (Default). One hitbox and one livery box for all three chassis.
- 2,500 to 3,500 triangles, about 700 for the far version. Flat shaded, plain material names, no textures.
- Liveries 2048 x 1024, five panels, using the engine's `liveryLayout`. Fix the box before anyone paints.
