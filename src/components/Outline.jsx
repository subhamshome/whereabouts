import { useMemo } from 'react';
import {
  geoConicConformal, geoAzimuthalEqualArea, geoPath, geoGraticule,
  geoArea, geoCentroid, geoDistance, geoBounds, geoAlbersUsa,
} from 'd3-geo';

const W = 640;
const H = 420;
const FAR = (30 * Math.PI) / 180; // parts further than this from the main landmass are not framed
const DOT_BELOW = 4; // islands smaller than this many pixels also get a dot
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30];

// The part of a country we frame the view on. If one landmass holds most of the
// area (USA, Chile, Russia), distant bits like Alaska or Easter Island are left
// out of the framing so the main shape fills the frame. Scattered island
// countries (Kiribati, Fiji, Cook Islands) are framed whole.
export function framingGeometry(geometry) {
  if (geometry.type !== 'MultiPolygon') return geometry;
  const parts = geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
  const areas = parts.map((p) => geoArea(p));
  const total = areas.reduce((a, b) => a + b, 0);
  const main = areas.indexOf(Math.max(...areas));
  if (areas[main] / total < 0.7) return geometry;
  const center = geoCentroid(parts[main]);
  const near = parts.filter((p, i) => i === main || geoDistance(geoCentroid(p), center) <= FAR);
  return { type: 'MultiPolygon', coordinates: near.map((p) => p.coordinates) };
}

// Country shape on a chart: fitted to the frame, with graticule lines whose
// spacing follows the zoom so a tiny island still gets a readable grid.
// A projection tuned to this one country, so shapes keep their true proportions.
// A world projection (Natural Earth, Mercator) stretches high-latitude countries
// like Iceland or Russia. Here: a conformal conic with standard parallels set
// inside the country's own latitude range, or a polar view near the poles.
export function projectionFor(framing) {
  const [lon, lat] = geoCentroid(framing);
  const [[, south], [, north]] = geoBounds(framing);
  let projection;
  if (Math.abs(lat) > 70) {
    projection = geoAzimuthalEqualArea().rotate([-lon, -lat]);
  } else {
    const span = north - south;
    projection = geoConicConformal()
      .rotate([-lon, 0])
      .parallels([south + span / 6, north - span / 6]);
  }
  return projection.fitExtent([[56, 44], [W - 56, H - 44]], framing);
}

// Country shape on a chart: fitted to the frame, with graticule lines whose
// spacing follows the zoom so a tiny island still gets a readable grid.
function usaLayout(feature, geometry) {
  // No graticule: the insets would make the lines meaningless. Parts outside the three
  // regions (far Pacific islands) are simply not drawn.
  const projection = geoAlbersUsa().fitExtent([[40, 30], [W - 40, H - 30]], feature);
  const path = geoPath(projection);
  const parts = geometry.type === 'MultiPolygon'
    ? geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates })) : [];
  const dots = parts.flatMap((part) => {
    const [[x0, y0], [x1, y1]] = path.bounds(part);
    const ok = [x0, y0, x1, y1].every(Number.isFinite);
    return ok && x1 - x0 < DOT_BELOW && y1 - y0 < DOT_BELOW ? [[(x0 + x1) / 2, (y0 + y1) / 2]] : [];
  });
  return { shape: path(feature) ?? '', grid: '', dots };
}

// The USA is drawn the way American maps do: the lower 48 in place, with Alaska and Hawaii
// moved into the corner, instead of cutting Alaska off at the edge of the frame.
export default function Outline({ geometry, albersUsa = false }) {
  const { shape, grid, dots } = useMemo(() => {
    const feature = { type: 'Feature', geometry };
    if (albersUsa) return usaLayout(feature, geometry);
    const framing = { type: 'Feature', geometry: framingGeometry(geometry) };
    const projection = projectionFor(framing);
    // Roughly how many pixels one degree covers here.
    const pxPerDegree = (projection.scale() * Math.PI) / 180 / 3.5;
    const step = STEPS.find((s) => s * pxPerDegree >= 70) ?? 30;
    // Only build grid lines near the country, otherwise a tiny island means
    // millions of world-wide lines that are thrown away by the clip.
    const corners = [[0, 0], [W, 0], [0, H], [W, H]].map((c) => projection.invert(c));
    const lons = corners.map((c) => c?.[0]);
    const lats = corners.map((c) => c?.[1]);
    const pad = step;
    let extent;
    if ([...lons, ...lats].every(Number.isFinite)) {
      extent = [[Math.max(-180, Math.min(...lons) - pad), Math.max(-90, Math.min(...lats) - pad)],
                [Math.min(180, Math.max(...lons) + pad), Math.min(90, Math.max(...lats) + pad)]];
    } else {
      const [[w, s], [e, n]] = geoBounds(framing);
      extent = [[Math.max(-180, w - pad * 6), Math.max(-90, s - pad * 6)],
                [Math.min(180, e + pad * 6), Math.min(90, n + pad * 6)]];
    }
    projection.clipExtent([[0, 0], [W, H]]);
    const path = geoPath(projection);
    // Atolls can be a pixel or less at this zoom; mark them so they can be seen.
    const parts = geometry.type === 'MultiPolygon'
      ? geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates })) : [];
    const dots = parts.flatMap((part) => {
      const [[x0, y0], [x1, y1]] = path.bounds(part);
      const ok = [x0, y0, x1, y1].every(Number.isFinite) && x1 >= 0 && y1 >= 0 && x0 <= W && y0 <= H;
      return ok && x1 - x0 < DOT_BELOW && y1 - y0 < DOT_BELOW ? [[(x0 + x1) / 2, (y0 + y1) / 2]] : [];
    });
    return {
      dots,
      shape: path(feature),
      grid: path(geoGraticule().extent(extent).step([step, step])()),
    };
  }, [geometry]);

  return (
    <svg className="outline" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Outline of a country to identify">
      <path className="outline-grid" d={grid} />
      <path className="outline-land" d={shape} />
      {dots.map(([x, y], i) => <circle key={i} className="outline-dot" cx={x} cy={y} r="3" />)}
    </svg>
  );
}
