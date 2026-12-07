// Fetches the OpenStreetMap data for the Maribor map once, from the Overpass API, and saves the raw
// response next to this file. The build never runs this; it reads the saved file.
//
//   node scripts/maribor/fetch.mjs
//
// Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BBOX } from './bbox.mjs';

const b = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;
const query = `[out:json][timeout:120];
(
  nwr["building"](${b});
  nwr["building:part"](${b});
  way["highway"](${b});
  way["area:highway"](${b});
  nwr["place"="square"](${b});
  nwr["natural"~"^(water|wood|scrub|grassland)$"](${b});
  nwr["waterway"](${b});
  nwr["water"](${b});
  nwr["leisure"~"^(park|garden|pitch|playground)$"](${b});
  nwr["landuse"~"^(grass|forest|meadow|recreation_ground|cemetery|allotments|vineyard|village_green)$"](${b});
  nwr["man_made"="bridge"](${b});
  node["natural"="tree"](${b});
  nwr["addr:street"="Vetrinjska ulica"](${b});
);
out body geom(${b});`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: {
    'User-Agent': 'kms-ctrl-create-map/1.0 (one-off build-time fetch for a student club website map)',
    'Content-Type': 'application/x-www-form-urlencoded',
  },
  body: new URLSearchParams({ data: query }),
});
if (!res.ok) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
const json = await res.json();
const out = fileURLToPath(new URL('./overpass.json', import.meta.url));
writeFileSync(out, JSON.stringify(json));
console.log(`${json.elements.length} elements -> ${out}`);
