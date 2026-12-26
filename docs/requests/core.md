# Requests from Core racing

Wait for Luke's go-ahead before starting the test track.

- **Tracks:** a test track as JSON in the engine's `TrackDef` format, with 24 grid slots, two heavy braking zones and one tight section. It replaces `standInTrack` in `src/viewer/standIn.ts`.
- **Tracks:** cameras `corner-26` and `corner-27` at Monaco (`s` 1545 and 1670 in `tracks/cameras/monaco.json`) stand behind the tunnel's wall and see nothing. The viewer leaves them out (`src/viewer/cameras.ts`). Better cameras for the way into the tunnel are welcome.
