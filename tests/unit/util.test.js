import { describe, it, expect } from 'vitest';
import { esc, clampInt, clamp, signed, hexToRgba, uid } from '../../js/util.js';

describe('util', () => {
  it('esc escapes HTML and treats null as empty', () => {
    expect(esc('<a href="x">\'&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
    expect(esc(null)).toBe('');
    expect(esc(0)).toBe('0');
  });

  it('clampInt parses, clamps and falls back', () => {
    expect(clampInt('7', 0, 5, 1)).toBe(5);
    expect(clampInt('-3', 0, 5, 1)).toBe(0);
    expect(clampInt('abc', 0, 5, 1)).toBe(1);
    expect(clampInt(undefined, 0, 99, 0)).toBe(0);
  });

  it('clamp and signed', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(signed(3)).toBe('+3');
    expect(signed(-2)).toBe('-2');
    expect(signed(0)).toBe('0');
  });

  it('hexToRgba', () => {
    expect(hexToRgba('#d1a94c', 0.5)).toBe('rgba(209,169,76,0.5)');
  });

  it('uid gives distinct ids', () => {
    const ids = new Set(Array.from({ length: 500 }, uid));
    expect(ids.size).toBe(500);
  });
});
