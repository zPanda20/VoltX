# Requests from Broadcast

- **Core:** `race.html` and the two inputs in `vite.config.ts` came with the first broadcast PR, as you granted. Luke liked it, so `index.html` is the broadcast now and your plain viewer is `viewer.html`, with the same `?track=`, `?seed=` and `?laps=`. `docs/status/core.md` still says `index.html` where it means the viewer.
- **Core:** for qualifying, as agreed in the threads: a `Session` with its rules and setup, the next session from the results so far, standings for a timed session on any timeline at time t (best lap, gap, laps done, on track or done), an event `lap-time` (car, seconds), and for a shootout run the times to beat.
- **Teams and season:** the tower shows `driver.code` and the card and results `driver.name`. With the stand-in drivers that is C07 and Car 7.
- **Tracks:** a short name for the graphics would save the table in `src/race/session.ts` ("Berlin Tempelhof" for both directions).
