// Outlines are loaded on demand in the browser; tests start with them already in place.
import { loadCountries } from './data/outlines.js';

await loadCountries();
