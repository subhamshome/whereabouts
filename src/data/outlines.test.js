import { describe, it, expect } from 'vitest';
import { unpackRing, unpackGeometry, loadCountries, places } from './outlines.js';

describe('packed outlines', () => {
  it('reads the encoded-polyline format (the published example)', () => {
    // From Google's polyline documentation: (38.5, -120.2), (40.7, -120.95), (43.252, -126.453).
    // The format puts the pairs in the order written, so here they come back as [38.5, -120.2] and so on.
    expect(unpackRing('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  });

  it('tells a Polygon from a MultiPolygon by its nesting', () => {
    expect(unpackGeometry(['_p~iF~ps|U']).type).toBe('Polygon');
    expect(unpackGeometry([['_p~iF~ps|U']]).type).toBe('MultiPolygon');
  });

  it('gives every place with an outline closed rings of real coordinates, and the names file stays small', async () => {
    const all = await loadCountries();
    expect(all).toHaveLength(places.length);
    for (const c of all.filter((x) => x.hasOutline)) {
      const polys = c.outline.type === 'Polygon' ? [c.outline.coordinates] : c.outline.coordinates;
      for (const poly of polys) for (const ring of poly) {
        expect(ring.length, c.name).toBeGreaterThanOrEqual(4);
        expect(ring[0], c.name).toEqual(ring.at(-1));
        for (const [lon, lat] of ring) {
          expect(Math.abs(lon) <= 180 && Math.abs(lat) <= 90, c.name).toBe(true);
        }
      }
    }
    expect(places.every((c) => !('outline' in c))).toBe(true);
  });
});
