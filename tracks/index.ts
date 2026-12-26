/** VoltX's circuits in the engine's track format. docs/tracks.md has their sources and credits. */
import type { CameraDef, TrackDef } from 'race-manager-3d-engine';
import bernCameras from './cameras/bern.json' with { type: 'json' };
import bernTrack from './bern.json' with { type: 'json' };
import clockwiseCameras from './cameras/berlin-clockwise.json' with { type: 'json' };
import berlinCameras from './cameras/berlin.json' with { type: 'json' };
import clockwise from './berlin-clockwise.json' with { type: 'json' };
import berlin from './berlin.json' with { type: 'json' };
import monacoCameras from './cameras/monaco.json' with { type: 'json' };
import monacoTrack from './monaco.json' with { type: 'json' };

/** The full Grand Prix lap with its real hills, as Parc Fermé has it. */
export const monaco: TrackDef = { ...(monacoTrack as unknown as TrackDef), cameras: monacoCameras as unknown as CameraDef[] };

/** Berlin Tempelhof, as Parc Fermé has it: flat, and run both ways round. The first is counterclockwise, the usual way. */
export const tempelhof: TrackDef = { ...(berlin as unknown as TrackDef), cameras: berlinCameras as unknown as CameraDef[] };
export const tempelhofClockwise: TrackDef = { ...(clockwise as unknown as TrackDef), cameras: clockwiseCameras as unknown as CameraDef[] };

/** Where along the pit lane those two are (m). */
const IN_THE_GARAGES = [125.01, 165];

/** Bern's street circuit of 2019 with its real hills, as Parc Fermé has it. */
export const bern: TrackDef = {
  ...(bernTrack as unknown as TrackDef),
  // Two of Parc Fermé's cameras beside the pit lane stand inside the garages, and would show a grey or black picture.
  cameras: (bernCameras as unknown as CameraDef[]).filter((camera) => !(camera.path === 'pit' && IN_THE_GARAGES.includes(camera.s))),
};

/** Where Bern's data is from. The game has to show this wherever it shows the circuit. */
export const BERN_CREDITS: readonly string[] = [
  'Track shape and town: © OpenStreetMap contributors, Open Database License (openstreetmap.org/copyright), by way of Protomaps.',
  'Heights: © swisstopo, swissALTI3D, by way of Mapterhorn.',
];

/** Where Tempelhof's data is from, to show wherever it is shown. */
export const TEMPELHOF_CREDITS: readonly string[] = [
  'Terminal, streets and parks: © OpenStreetMap contributors, Open Database License (openstreetmap.org/copyright).',
  // No credit required (dl-de/zero-2-0); named so that it is known.
  'Aerial photo and building heights: Geoportal Berlin (Digitale Orthophotos 2023, Gebäudehöhen 2022), dl-de/zero-2-0.',
];

/** Where Monaco's data is from. The game has to show this wherever it shows the circuit. */
export const CREDITS: readonly string[] = [
  'Track shape, town and coast: © OpenStreetMap contributors, Open Database License (openstreetmap.org/copyright), by way of Protomaps.',
  'Heights: © Mapterhorn. Road heights in the tunnel: TracingInsights-Archive/2025 (Apache 2.0).',
];
