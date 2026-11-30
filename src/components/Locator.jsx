import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { geoOrthographic, geoPath, geoGraticule, geoCentroid, geoDistance } from 'd3-geo';
import { feature } from 'topojson-client';
import landTopology from 'world-atlas/land-110m.json';

const COARSE = feature(landTopology, landTopology.objects.land);
const SIZE = 112;
const RADIUS = SIZE / 2 - 3;
export const MAX_ZOOM = 40;
const FINE_FROM = 4; // load the detailed coastlines once zoomed in past this
const GRID_STEPS = [10, 5, 2, 1, 0.5];
const DEG = 180 / Math.PI;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

// View maths, kept pure so it can be tested without a browser.
export const zoomView = (view, factor) => ({ ...view, k: clamp(view.k * factor, 1, MAX_ZOOM) });

// Drag by (dx, dy) in globe pixels: the surface follows the pointer, and the
// further in you are, the less a pixel of drag turns the globe.
export const panView = (view, dx, dy) => {
  const degPerPx = DEG / (RADIUS * view.k);
  return { ...view, lon: wrapLon(view.lon - dx * degPerPx), lat: clamp(view.lat + dy * degPerPx, -90, 90) };
};

// A small globe turned to face the country, with the country picked out in gold, and a
// ring around it while it is too small to see. Zoom with the buttons, mouse wheel, pinch or + / -; turn it by dragging or with the arrow keys.
export default function Locator({ geometry }) {
  const feat = useMemo(() => ({ type: 'Feature', geometry }), [geometry]);
  const home = useMemo(() => geoCentroid(feat), [feat]);
  const startView = useMemo(() => ({ lon: home[0], lat: home[1], k: 1 }), [home]);
  const [view, setView] = useState(startView);
  const [fine, setFine] = useState(null);
  const clipId = useId();
  const svgRef = useRef(null);
  const pointers = useRef(new Map());

  useEffect(() => setView(startView), [startView]);

  // Detailed coastlines are a separate download, fetched only when you zoom in.
  useEffect(() => {
    if (view.k > FINE_FROM && !fine) {
      import('world-atlas/land-50m.json').then((m) => {
        const topology = m.default;
        setFine(feature(topology, topology.objects.land));
      });
    }
  }, [view.k, fine]);

  // Wheel zoom needs a non-passive listener so the page does not scroll as well.
  useEffect(() => {
    const el = svgRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      setView((v) => zoomView(v, Math.exp(-e.deltaY * 0.0015)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const drawn = useMemo(() => {
    const radius = RADIUS * view.k;
    const projection = geoOrthographic()
      .rotate([-view.lon, -view.lat])
      .translate([SIZE / 2, SIZE / 2])
      .scale(radius)
      .clipAngle(90);
    const path = geoPath(projection);
    const pxPerDegree = radius / DEG;
    const step = GRID_STEPS.find((s) => s * pxPerDegree >= 14) ?? 0.5;
    const [[x0, y0], [x1, y1]] = path.bounds(feat);
    const onNearSide = geoDistance(home, [view.lon, view.lat]) < Math.PI / 2;
    const speck = Number.isFinite(x0) && Math.max(x1 - x0, y1 - y0) < 9;
    const at = projection(home);
    return {
      land: path(view.k > FINE_FROM && fine ? fine : COARSE),
      grid: path(geoGraticule().step([step, step])()),
      shape: path(feat),
      ring: onNearSide && speck && at ? at : null,
    };
  }, [view, feat, home, fine]);

  const onPointerDown = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const now = { x: e.clientX, y: e.clientY };
    const rect = svgRef.current.getBoundingClientRect();
    const toGlobe = SIZE / (rect.width || SIZE); // screen pixels -> globe units
    if (pointers.current.size === 2) {
      // pinch: compare the distance between the two fingers before and after
      const [other] = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 0 && after > 0) setView((v) => zoomView(v, after / before));
    } else {
      setView((v) => panView(v, (now.x - prev.x) * toGlobe, (now.y - prev.y) * toGlobe));
    }
    pointers.current.set(e.pointerId, now);
  };
  const onPointerUp = (e) => pointers.current.delete(e.pointerId);

  const onKeyDown = (e) => {
    const nudge = 12;
    const moves = { ArrowLeft: [nudge, 0], ArrowRight: [-nudge, 0], ArrowUp: [0, nudge], ArrowDown: [0, -nudge] };
    if (moves[e.key]) setView((v) => panView(v, ...moves[e.key]));
    else if (e.key === '+' || e.key === '=') setView((v) => zoomView(v, 1.5));
    else if (e.key === '-') setView((v) => zoomView(v, 1 / 1.5));
    else if (e.key === '0') setView(startView);
    else return;
    e.preventDefault();
  };

  const zoomed = view.k > 1.001;
  return (
    <div className="locator-box" role="group" aria-label="Location globe">
      <svg ref={svgRef} className="locator" viewBox={`0 0 ${SIZE} ${SIZE}`} tabIndex={0} role="img"
        aria-label="Globe showing where the place is. Drag to turn it, scroll to zoom, or use the arrow keys, plus and minus."
        data-zoom={view.k.toFixed(2)}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp} onKeyDown={onKeyDown}>
        <defs><clipPath id={clipId}><circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} /></clipPath></defs>
        <circle className="locator-sea" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
        <g clipPath={`url(#${clipId})`}>
          <path className="locator-grid" d={drawn.grid} />
          <path className="locator-land" d={drawn.land} />
          <path className="locator-country" d={drawn.shape} />
          {drawn.ring && <circle className="locator-ring" cx={drawn.ring[0]} cy={drawn.ring[1]} r="6" />}
        </g>
        <circle className="locator-edge" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
      </svg>
      <div className="locator-controls">
        <button type="button" className="quiet small" aria-label="Zoom out" onClick={() => setView((v) => zoomView(v, 1 / 1.6))}
          disabled={!zoomed}>−</button>
        <button type="button" className="quiet small" aria-label="Zoom in" onClick={() => setView((v) => zoomView(v, 1.6))}
          disabled={view.k >= MAX_ZOOM - 0.001}>+</button>
        <button type="button" className="quiet small" onClick={() => setView(startView)}>Reset</button>
      </div>
    </div>
  );
}
