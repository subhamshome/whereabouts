// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { loadCountries } from './data/outlines.js';
import Outline from './components/Outline.jsx';

const countries = await loadCountries();

afterEach(cleanup);
const by = (iso3) => countries.find((c) => c.iso3 === iso3);

describe('United States outline', () => {
  it('draws Alaska and Hawaii as insets inside the frame instead of cutting them off', () => {
    render(<Outline geometry={by('USA').outline} albersUsa />);
    const d = document.querySelector('.outline-land').getAttribute('d');
    expect(d.length).toBeGreaterThan(500);
    expect(d).not.toMatch(/NaN/);
    const xs = [...d.matchAll(/[ML]?(-?\d+\.?\d*),(-?\d+\.?\d*)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(Math.min(...xs.map((p) => p[0]))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs.map((p) => p[0]))).toBeLessThanOrEqual(640);
    expect(Math.max(...xs.map((p) => p[1]))).toBeLessThanOrEqual(420);
    expect(document.querySelector('.outline-grid').getAttribute('d')).toBe('');
  });
  it('other countries still get their own grid', () => {
    render(<Outline geometry={by('FRA').outline} />);
    expect(document.querySelector('.outline-grid').getAttribute('d').length).toBeGreaterThan(10);
  });
});
