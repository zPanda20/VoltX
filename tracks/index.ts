/** VoltX's circuits in the engine's track format. docs/tracks.md has their sources and credits. */
import type { CameraDef, TrackDef } from 'race-manager-3d-engine';
import monacoCameras from './cameras/monaco.json' with { type: 'json' };
import monacoTrack from './monaco.json' with { type: 'json' };
import testTrack from './test.json' with { type: 'json' };

/** The full Grand Prix lap with its real hills, as Parc Fermé has it. */
export const monaco: TrackDef = { ...(monacoTrack as unknown as TrackDef), cameras: monacoCameras as unknown as CameraDef[] };

/** A plain flat loop to measure the race rules on, not one of the circuits. Built by build/test.ts. */
export const test: TrackDef = testTrack as unknown as TrackDef;

/** Where the data is from. The game has to show this wherever it shows the circuit. */
export const CREDITS: readonly string[] = [
  'Track shape, town and coast: © OpenStreetMap contributors, Open Database License (openstreetmap.org/copyright), by way of Protomaps.',
  'Heights: © Mapterhorn. Road heights in the tunnel: TracingInsights-Archive/2025 (Apache 2.0).',
];
