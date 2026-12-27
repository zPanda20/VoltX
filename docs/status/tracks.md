# Tracks: status

## Done
- Monaco, full lap, with real hills, pit lane, tunnel, town and harbour. See `docs/tracks.md`.
- Tempelhof both ways round, from Parc Fermé. 24 cars finish, and all 24 stop in the pit lane each way, on engine
  v0.5.0 and v0.6.0 (with a throwaway stop rule in `tests/tracks.test.ts`).

- Bern (2019), from Parc Fermé. 24 cars pit, stop in their boxes and finish (with the throwaway stop rule, seed 2).
  Across other seeds an odd car retires from contact, as at Monaco and Tempelhof.

- Parc Fermé's 11 other E-Prix circuits (`tracks/parc.ts`). Each builds, 24 cars race it, and every TV camera was looked at.

## Left
- The 11 are not in the page's menu until Broadcast and then Core apply the patches in `docs/requests/tracks.md`.
- Long Beach is not copied: Parc Fermé has the current IndyCar lap, not the Formula E one.
- 60 frames per second on a laptop is not measured. The cloud machine has no graphics card. In the page's own count, a frame is about
  175 to 235 thousand triangles at Monaco and 345 to 440 thousand at Tempelhof and 214 to 442 thousand at Bern.
- The page doesn't offer Bern yet: `docs/requests/tracks.md` has the patch for Core.
- The invented circuits.

## Good to know
- The scenery has a `Track` of its own, because the land changes `heightAt` beside the road. The race keeps its own.
- Parc Fermé runs engine v0.4.0 and VoltX v0.5.0. The data and the drawing code work on v0.5.0 unchanged.
