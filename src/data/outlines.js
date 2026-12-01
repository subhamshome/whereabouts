import places from './countries.json';

const SCALE = 100000;

// Reads one ring written by data-build/pack_outlines.py: base-32 digits holding the difference
// between each point and the one before it.
export function unpackRing(text) {
  const ring = [];
  let i = 0, x = 0, y = 0;
  const next = () => {
    let shift = 0, value = 0, code;
    do {
      code = text.charCodeAt(i++) - 63;
      value |= (code & 0x1f) << shift;
      shift += 5;
    } while (code >= 0x20);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (i < text.length) {
    x += next();
    y += next();
    ring.push([x / SCALE, y / SCALE]);
  }
  return ring;
}

export function unpackGeometry(packed) {
  if (typeof packed[0] === 'string') return { type: 'Polygon', coordinates: packed.map(unpackRing) };
  return { type: 'MultiPolygon', coordinates: packed.map((poly) => poly.map(unpackRing)) };
}

let loaded = null; // the full list once outlines have arrived
let loading = null;

// Names, capitals and flags: small, ready at once. Outlines are not here.
export { places };

// The list with every outline attached. The first call fetches the outlines file; later calls reuse it.
export function loadCountries() {
  loading ??= import('./outlines.json').then(({ default: packed }) => {
    loaded = places.map((c) => (c.hasOutline ? { ...c, outline: unpackGeometry(packed[c.iso3]) } : c));
    return loaded;
  });
  return loading;
}

// The full list if it has already arrived, otherwise null.
export const loadedCountries = () => loaded;
