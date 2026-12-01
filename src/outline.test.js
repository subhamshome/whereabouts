import { describe, it, expect } from 'vitest';
import { geoArea } from 'd3-geo';
import { loadCountries } from './data/outlines.js';
import { framingGeometry } from './components/Outline.jsx';

const by = (n) => countries.find((c) => c.name === n);
const parts = (g) => (g.type === 'Polygon' ? 1 : g.coordinates.length);

describe('outline data and framing', () => {
  it('polygons have d3 winding (small area, not the whole globe)', () => {
    for (const c of countries.filter((x) => x.outline && x.name !== 'Antarctica')) {
      expect(geoArea(c.outline), c.name).toBeLessThan(1);
    }
  });
  it('drops far-off territory from the framing of mainland-dominated countries', () => {
    const us = by('United States');
    expect(parts(framingGeometry(us.outline))).toBeLessThan(parts(us.outline));
  });
  it('keeps scattered island countries whole', () => {
    for (const n of ['Kiribati', 'Cook Islands', 'Fiji']) {
      expect(parts(framingGeometry(by(n).outline)), n).toBe(parts(by(n).outline));
    }
  });
});

import { geoPath } from 'd3-geo';
import { projectionFor } from './components/Outline.jsx';

const countries = await loadCountries();

// Real-world width/height of a country, measured on the ground, versus as drawn.
function groundAspect(name) {
  const c = countries.find((x) => x.name === name);
  const framing = { type: 'Feature', geometry: framingGeometry(c.outline) };
  const [[x0, y0], [x1, y1]] = geoPath(projectionFor(framing)).bounds(framing);
  return (x1 - x0) / (y1 - y0);
}

describe('shapes are not stretched', () => {
  // Expected ratios from true ground extent (km): Iceland ~500 x 330, Norway,
  // Italy, Chile are tall; Russia is wide. Tolerance covers outlying parts.
  it('Iceland is about 1.5x wider than tall', () => {
    expect(groundAspect('Iceland')).toBeGreaterThan(1.3);
    expect(groundAspect('Iceland')).toBeLessThan(1.8);
  });
  it('Chile stays a tall thin strip', () => {
    // ~780 km wide x ~4280 km tall on the ground => about 0.18
    expect(groundAspect('Chile')).toBeGreaterThan(0.14);
    expect(groundAspect('Chile')).toBeLessThan(0.22);
  });
  it('Russia is wide, not folded round the globe', () => {
    const a = groundAspect('Russia');
    expect(a).toBeGreaterThan(1.8);
    expect(a).toBeLessThan(3.2);
  });
  it('every country projects without NaN', () => {
    for (const c of countries.filter((x) => x.outline)) {
      const framing = { type: 'Feature', geometry: framingGeometry(c.outline) };
      const d = geoPath(projectionFor(framing))(framing);
      expect(d, c.name).toBeTruthy();
      expect(d, c.name).not.toMatch(/NaN/);
    }
  });
});

describe('outline detail survives the build', () => {
  const biggestRing = (name) => {
    const g = by(name).outline;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return Math.max(...polys.map((p) => p[0].length));
  };
  // Regression: countries on the date line were simplified as if 360 degrees wide,
  // collapsing Fiji's main island to a hexagon.
  it('keeps real coastline detail on date-line countries', () => {
    expect(biggestRing('Fiji')).toBeGreaterThan(150); // the hexagon bug left ~6
    expect(biggestRing('New Zealand')).toBeGreaterThan(300);
    expect(biggestRing('Russia')).toBeGreaterThan(1000);
  });
  it('is detailed for the Netherlands, Iceland and Greece', () => {
    for (const n of ['Netherlands', 'Iceland', 'Greece']) expect(biggestRing(n), n).toBeGreaterThan(300);
  });
  it('records where each outline came from', () => {
    for (const c of countries) expect(['Eurostat GISCO', 'geoBoundaries', 'Natural Earth', 'OpenStreetMap'], c.name).toContain(c.outlineSource);
  });
});
