/**
 * Parc Fermé's other E-Prix circuits, as it has them: parc/ is a copy (parc/sync.ts), drawn by scenery/parc.ts.
 * They are apart from index.ts so that the page need not load them until one is picked.
 */
import { Track, type CameraDef, type TrackDef } from 'race-manager-3d-engine';
import hongKongCameras from './parc/tracks/cameras/hong-kong.json' with { type: 'json' };
import hongKongTrack from './parc/tracks/hong-kong.json' with { type: 'json' };
import londonCameras from './parc/tracks/cameras/london.json' with { type: 'json' };
import londonTrack from './parc/tracks/london.json' with { type: 'json' };
import marrakeshCameras from './parc/tracks/cameras/marrakesh.json' with { type: 'json' };
import marrakeshTrack from './parc/tracks/marrakesh.json' with { type: 'json' };
import montrealCameras from './parc/tracks/cameras/montreal-street.json' with { type: 'json' };
import montrealTrack from './parc/tracks/montreal-street.json' with { type: 'json' };
import newYorkCameras from './parc/tracks/cameras/new-york.json' with { type: 'json' };
import newYorkTrack from './parc/tracks/new-york.json' with { type: 'json' };
import parisCameras from './parc/tracks/cameras/paris.json' with { type: 'json' };
import parisTrack from './parc/tracks/paris.json' with { type: 'json' };
import puntaDelEsteCameras from './parc/tracks/cameras/punta-del-este.json' with { type: 'json' };
import puntaDelEsteTrack from './parc/tracks/punta-del-este.json' with { type: 'json' };
import romeCameras from './parc/tracks/cameras/rome.json' with { type: 'json' };
import romeTrack from './parc/tracks/rome.json' with { type: 'json' };
import santiagoCameras from './parc/tracks/cameras/santiago.json' with { type: 'json' };
import santiagoTrack from './parc/tracks/santiago.json' with { type: 'json' };
import saoPauloCameras from './parc/tracks/cameras/sao-paulo.json' with { type: 'json' };
import saoPauloTrack from './parc/tracks/sao-paulo.json' with { type: 'json' };
import seoulCameras from './parc/tracks/cameras/seoul.json' with { type: 'json' };
import seoulTrack from './parc/tracks/seoul.json' with { type: 'json' };

/**
 * Parc Fermé's saved cameras were placed without knowing how deep its garages are, so at some circuits a few stand
 * inside them and film a blank wall. Those are left out. `moved` brings others, named by their place in the file, out
 * from behind a wall of the race day's stands.
 */
function outside(def: TrackDef, cameras: CameraDef[], moved: Record<number, Partial<CameraDef>>): CameraDef[] {
  const track = new Track(def);
  const lane = track.paths.pit;
  const boxes = def.data?.pitBoxes as { from: number; spacing: number; side: number; count: number } | undefined;
  return cameras.map((camera, i) => ({ ...camera, ...moved[i] })).filter((camera) => {
    const path = track.paths[camera.path];
    if (!lane || !boxes || !path) return true;
    const [x, z] = path.pointAt(camera.s, camera.lateral);
    const { s } = lane.project(x, z);
    if (s < boxes.from - boxes.spacing / 2 || s > boxes.from + (boxes.count - 0.5) * boxes.spacing) return true;
    // How far behind the middle of the pit lane, on the garages' side. They start 3 m past its edge and are 11 m deep.
    const [mx, mz] = lane.pointAt(s);
    const [sx, sz] = lane.pointAt(s, Math.sign(boxes.side));
    const out = (x - mx) * (sx - mx) + (z - mz) * (sz - mz);
    return out < lane.halfAt(s) + 2 || out > lane.halfAt(s) + 15;
  });
}

/** One circuit with where its data is from. The game has to show `credits` wherever it shows the circuit. */
const circuit = (track: unknown, cameras: unknown, heights: string, moved: Record<number, Partial<CameraDef>> = {}) => ({
  def: { ...(track as TrackDef), cameras: outside(track as TrackDef, cameras as CameraDef[], moved) } as TrackDef,
  credits: ['Track shape and surroundings: © OpenStreetMap contributors, Open Database License (openstreetmap.org/copyright), by way of Protomaps.', heights] as readonly string[],
});

export const PARC = {
  'hong-kong': circuit(hongKongTrack, hongKongCameras, 'Ground: the 2020 LiDAR survey of the Civil Engineering and Development Department, Government of the Hong Kong SAR, by way of csdi.gov.hk. Hills: Copernicus DEM (© DLR/Airbus, provided under Copernicus by the EU and ESA), by way of Mapterhorn.'),
  london: circuit(londonTrack, londonCameras, 'Heights: Environment Agency, LIDAR Composite, 1 m (Open Government Licence v3.0), by way of Mapterhorn.', { 19: { lateral: 8 }, 23: { lateral: 9 } }),
  marrakesh: circuit(marrakeshTrack, marrakeshCameras, 'Slope: Copernicus DEM (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA) and NASA SRTM.'),
  'montreal-street': circuit(montrealTrack, montrealCameras, 'Heights: Natural Resources Canada, High Resolution Digital Elevation Model mosaic (Open Government Licence - Canada). Road edges: Ville de Montréal, LiDAR aérien 2015 (CC BY 4.0).'),
  'new-york': circuit(newYorkTrack, newYorkCameras, 'Heights: U.S. Geological Survey, by way of Mapterhorn. Aerial photo: USDA NAIP, 2022. Sheds and cranes: the 2014 laser survey of New York City.'),
  paris: circuit(parisTrack, parisCameras, 'Heights: IGN, LiDAR HD, BD ORTHO and BD TOPO (Licence Ouverte 2.0).'),
  'punta-del-este': circuit(puntaDelEsteTrack, puntaDelEsteCameras, 'Heights: Copernicus DEM, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.'),
  rome: circuit(romeTrack, romeCameras, 'Heights and buildings: Regione Lazio, Carta Tecnica Regionale 1:5,000 and Database Geotopografico (CC BY 4.0).'),
  santiago: circuit(santiagoTrack, santiagoCameras, 'Slope: Copernicus DEM (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA), NASA SRTM and ALOS World 3D 30 m (© JAXA).'),
  'sao-paulo': circuit(saoPauloTrack, saoPauloCameras, 'Heights: Prefeitura Municipal de São Paulo, 2017 laser survey, by way of the Registry of Open Data on AWS.'),
  seoul: circuit(seoulTrack, seoulCameras, 'Heights: Seoul Metropolitan Government, spot heights of the National Geographic Information Institute\'s 1:5,000 map, 2023 (data.seoul.go.kr, KOGL Type 1).'),
};
export type ParcId = keyof typeof PARC;
