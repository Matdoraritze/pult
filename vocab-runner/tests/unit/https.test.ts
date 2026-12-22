import { describe, expect, it } from 'vitest';
import { secureUrl } from '../../src/https';

describe('Wechsel auf https://', () => {
  it('behält Pfad, Parameter und Seite bei', () => {
    expect(secureUrl('http://xn--deineprsentation-1nb.org/vocab-runner/?a=1#/figuren')).toBe('https://xn--deineprsentation-1nb.org/vocab-runner/?a=1#/figuren');
  });

  it.each([
    ['schon verschlüsselt', 'https://example.org/vocab-runner/'],
    ['Entwicklungsserver', 'http://localhost:5173/'],
    ['Rechner im Heimnetz', 'http://192.168.0.20/vocab-runner/'],
    ['Rechnername ohne Punkt', 'http://werkstatt/vocab-runner/'],
    ['IPv6', 'http://[::1]/vocab-runner/'],
    ['eigener Port', 'http://example.org:8080/'],
    ['lokale Datei', 'file:///tmp/index.html'],
  ])('lässt die Adresse in Ruhe: %s', (_, href) => {
    expect(secureUrl(href)).toBeNull();
  });
});
