// Münze der „Wortstadt“: Perlrand, vertieftes Feld und ein erhabener Stern auf beiden Seiten.
import { Geo } from '../mesh';

export function coinGeo(far: boolean): Geo {
  const g = new Geo(1024);
  g.use('glatt');
  const R = 0.34;
  const seg = far ? 12 : 30;
  // Profil [Radius, Tiefe] von der Mitte der Vorderseite über den Rand zur Rückseite
  const half: [number, number][] = far ? [[0, 0.03], [0.26, 0.03], [0.3, 0.05], [R, 0.03]] : [[0, 0.022], [0.245, 0.022], [0.265, 0.046], [0.3, 0.052], [0.33, 0.044], [R, 0.026]];
  const p: [number, number][] = [...half, ...[...half].reverse().map(([r, z]): [number, number] => [r, -z])];
  for (let i = 0; i < p.length - 1; i++) {
    const [r0, z0] = p[i];
    const [r1, z1] = p[i + 1];
    const l = Math.hypot(r1 - r0, z1 - z0) || 1;
    // Normale im Schnitt (radial, z)
    const nr = -(z1 - z0) / l;
    const nz = (r1 - r0) / l;
    const base = g.nv;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const q = Math.sin(a);
      g.vert(c * r0, q * r0, z0, c * nr, q * nr, nz, -q, c, 0, 0, 0);
      g.vert(c * r1, q * r1, z1, c * nr, q * nr, nz, -q, c, 0, 0, 0);
    }
    for (let s = 0; s < seg; s++) {
      const b = base + s * 2;
      if (r0 > 1e-6) g.tri(b, b + 1, b + 3).tri(b, b + 3, b + 2);
      else g.tri(b, b + 1, b + 3);
    }
  }
  // Stern: flache Pyramide, fängt das Licht in jeder Drehung
  for (const side of [1, -1]) {
    const pts = Array.from({ length: 10 }, (_, i) => {
      const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
      const r = i % 2 ? 0.088 : 0.205;
      return [Math.cos(a) * r * side, Math.sin(a) * r, side * 0.02] as const;
    });
    for (let i = 0; i < 10; i++) g.tri3([0, 0, side * (far ? 0.05 : 0.062)], pts[i], pts[(i + 1) % 10]);
  }
  return g;
}
