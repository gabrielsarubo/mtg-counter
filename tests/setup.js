/* Runs before every unit test file (see vitest.config.js).
   - Puts the real index.html markup into jsdom, so modules that read the DOM at import time work.
   - Stubs browser APIs jsdom lacks (matchMedia).
   - Tracks listeners added to document/window and removes them after each test,
     because every test boots a fresh copy of the app on the same document. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, vi } from 'vitest';

// Vitest runs from the project root (where vitest.config.js lives).
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
  .replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<link[^>]*>/gi, '');
const parsed = new DOMParser().parseFromString(html, 'text/html');

function resetDocument() {
  document.head.innerHTML = parsed.head.innerHTML;
  document.body.innerHTML = parsed.body.innerHTML;
}

/* Desktop by default; bootApp({ phone: true }) sets window.__phoneLayout for the portrait-phone layout. */
window.matchMedia = (query) => ({
  matches: !!window.__phoneLayout && query.includes('portrait'),
  media: query,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
});

const tracked = [];
for (const target of [document, window]) {
  const add = target.addEventListener.bind(target);
  target.addEventListener = (...args) => { tracked.push([target, args]); add(...args); };
}

beforeEach(() => {
  resetDocument();
  localStorage.clear();
  sessionStorage.clear();
  window.__phoneLayout = false;
});

afterEach(() => {
  for (const [target, args] of tracked.splice(0)) target.removeEventListener(...args);
  vi.useRealTimers();
});
