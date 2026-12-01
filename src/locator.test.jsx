// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadCountries } from './data/outlines.js';
import Locator, { zoomView, panView, MAX_ZOOM } from './components/Locator.jsx';

const countries = await loadCountries();

afterEach(cleanup);
const by = (n) => countries.find((c) => c.name === n);
const zoom = (c) => Number(c.querySelector('svg.locator').getAttribute('data-zoom'));
const ring = (c) => !!c.querySelector('.locator-ring');

describe('locator globe', () => {
  it('draws for every country with an outline, picks it out, and never produces NaN', () => {
    for (const c of countries.filter((x) => x.outline)) {
      const { container } = render(<Locator geometry={c.outline} />);
      for (const cls of ['.locator-land', '.locator-country', '.locator-grid']) {
        const d = container.querySelector(cls).getAttribute('d');
        expect(d, `${c.name} ${cls}`).toBeTruthy();
        expect(d, `${c.name} ${cls}`).not.toMatch(/NaN/);
      }
      cleanup();
    }
  }, 60000);

  it('rings a country while it is too small to see, not a big one', () => {
    for (const n of ['Tuvalu', 'Nauru', 'Malta', 'Monaco']) {
      const { container } = render(<Locator geometry={by(n).outline} />);
      expect(ring(container), n).toBe(true);
      cleanup();
    }
    for (const n of ['Russia', 'Brazil', 'Australia']) {
      const { container } = render(<Locator geometry={by(n).outline} />);
      expect(ring(container), n).toBe(false);
      cleanup();
    }
  });
});

describe('zoom and turn', () => {
  it('starts at 1x with zoom out disabled; + and - and Reset work', async () => {
    const user = userEvent.setup();
    const { container } = render(<Locator geometry={by('Malta').outline} />);
    expect(zoom(container)).toBe(1);
    expect(screen.getByRole('button', { name: 'Zoom out' }).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoom(container)).toBeGreaterThan(1.5);
    expect(screen.getByRole('button', { name: 'Zoom out' }).disabled).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(zoom(container)).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(zoom(container)).toBe(1);
  });

  it('mouse wheel zooms, and never past the limits', () => {
    const { container } = render(<Locator geometry={by('Malta').outline} />);
    const svg = container.querySelector('svg.locator');
    fireEvent.wheel(svg, { deltaY: -300 });
    expect(zoom(container)).toBeGreaterThan(1.3);
    for (let i = 0; i < 6; i++) fireEvent.wheel(svg, { deltaY: -1000 });   // each is about 4.5x
    expect(zoom(container)).toBe(MAX_ZOOM);
    for (let i = 0; i < 8; i++) fireEvent.wheel(svg, { deltaY: 1000 });
    expect(zoom(container)).toBe(1);
  }, 30000);

  it('the ring goes away once you zoom in far enough to see the island', async () => {
    const user = userEvent.setup();
    const { container } = render(<Locator geometry={by('Malta').outline} />);
    expect(ring(container)).toBe(true);
    // Malta is only ~0.5 degrees across, so it stays a speck until roughly 20x.
    for (let i = 0; i < 9; i++) await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoom(container)).toBeGreaterThan(20);
    expect(ring(container)).toBe(false);
  });

  it('zooming in loads the detailed coastlines', async () => {
    const user = userEvent.setup();
    const { container } = render(<Locator geometry={by('Greece').outline} />);
    const coarse = container.querySelector('.locator-land').getAttribute('d').length;
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await waitFor(() => expect(container.querySelector('.locator-land').getAttribute('d').length).toBeGreaterThan(coarse));
  });

  it('keyboard: arrows turn it, + and - zoom, 0 resets', async () => {
    const user = userEvent.setup();
    const { container } = render(<Locator geometry={by('Malta').outline} />);
    const svg = container.querySelector('svg.locator');
    const before = container.querySelector('.locator-land').getAttribute('d');
    svg.focus();
    await user.keyboard('{ArrowLeft}{ArrowUp}');
    expect(container.querySelector('.locator-land').getAttribute('d')).not.toBe(before);
    await user.keyboard('++');
    expect(zoom(container)).toBeGreaterThan(2);
    await user.keyboard('0');
    expect(zoom(container)).toBe(1);
    expect(container.querySelector('.locator-land').getAttribute('d')).toBe(before);
  });

  it('is not draggable by accident: controls are plain buttons that do not submit a form', async () => {
    const user = userEvent.setup();
    let submitted = false;
    render(<form onSubmit={(e) => { e.preventDefault(); submitted = true; }}><Locator geometry={by('Malta').outline} /></form>);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(submitted).toBe(false);
  });
});

describe('view maths', () => {
  const v = { lon: 10, lat: 20, k: 1 };
  it('zoom is clamped', () => {
    expect(zoomView(v, 0.01).k).toBe(1);
    expect(zoomView(v, 1e6).k).toBe(MAX_ZOOM);
  });
  it('dragging right moves the centre west, dragging down moves it north', () => {
    const p = panView(v, 10, 10);
    expect(p.lon).toBeLessThan(10);
    expect(p.lat).toBeGreaterThan(20);
  });
  it('a pixel of drag turns the globe less when zoomed in', () => {
    const near = panView({ ...v, k: 1 }, 10, 0);
    const far = panView({ ...v, k: 20 }, 10, 0);
    expect(10 - far.lon).toBeLessThan((10 - near.lon) / 10);
  });
  it('wraps longitude and stops at the poles', () => {
    expect(panView({ lon: 179, lat: 0, k: 1 }, -100, 0).lon).toBeLessThan(0); // crossed the date line
    expect(panView({ lon: 0, lat: 89, k: 1 }, 0, 500).lat).toBe(90);
    expect(panView({ lon: 0, lat: -89, k: 1 }, 0, -500).lat).toBe(-90);
  });
});
