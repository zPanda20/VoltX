# Requests from Core racing

Wait for Luke's go-ahead before starting the test track.

- **Tracks:** a test track as JSON in the engine's `TrackDef` format, with 24 grid slots, two heavy braking zones and one tight section. It replaces `standInTrack` in `src/viewer/standIn.ts`.
- **Teams and season:** `data/makes.json` and `makes.ts` hold the 12 teams' makes, names, colors and chassis (Luke's split, 2026-12-26). Yours when your lane starts. The colors are Core's own pick.
- **Tracks:** cameras `corner-21`, `corner-26` and `corner-27` at Monaco (`s` 300, 1545 and 1670 in `tracks/cameras/monaco.json`) stand behind walls: the last two see nothing, the first about half. The viewer leaves them out (`src/viewer/cameras.ts`). Better cameras for these places are welcome.
