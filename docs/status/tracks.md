# Tracks: status

## Done
- Monaco, full lap, with real hills, pit lane, tunnel, town and harbour. See `docs/tracks.md`.

## Left
- The viewer doesn't show it yet: `docs/requests/tracks.md` has the patch for Core.
- 60 frames per second on a laptop is not measured. The cloud machine has no graphics card. A frame is about 90 to 125 thousand triangles.
- The test track, Tempelhof, Berne and the invented circuits.

## Good to know
- The scenery has a `Track` of its own, because the land changes `heightAt` beside the road. The race keeps its own.
- Parc Fermé runs engine v0.4.0 and VoltX v0.5.0. The data and the drawing code work on v0.5.0 unchanged.
