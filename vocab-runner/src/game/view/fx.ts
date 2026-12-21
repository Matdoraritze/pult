// Kleine Effekte: Funken (Münzen, Tore), Staub (Landung, Rutschen), Ringwelle beim Durchlaufen eines Tores.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Points,
  RingGeometry,
  ShaderMaterial,
  type Blending,
  type Texture,
} from 'three';

class ParticleSystem {
  readonly points: Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private baseSize: Float32Array;
  private grav: Float32Array;
  private next = 0;
  /** lebt gerade ein Funke? Sonst wird weder gerechnet noch gezeichnet. */
  private alive = false;
  readonly material: ShaderMaterial;

  constructor(private capacity: number, tex: Texture, blending: Blending) {
    const g = new BufferGeometry();
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity).fill(1);
    this.baseSize = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('pcolor', new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('psize', new BufferAttribute(this.size, 1).setUsage(DynamicDrawUsage));
    g.setAttribute('palpha', new BufferAttribute(this.alpha, 1).setUsage(DynamicDrawUsage));
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending,
      uniforms: { map: { value: tex }, scale: { value: 400 } },
      vertexShader: /* glsl */ `
        attribute vec3 pcolor; attribute float psize; attribute float palpha;
        uniform float scale;
        varying vec3 vC; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = psize * scale / max(0.5, -mv.z);
          vC = pcolor; vA = palpha;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; varying vec3 vC; varying float vA;
        void main() {
          float a = texture2D(map, gl_PointCoord).a * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vC, a);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
  }

  burst(x: number, y: number, z: number, n: number, color: Color, o: { speed?: number; up?: number; life?: number; size?: number; gravity?: number; spread?: number; back?: number } = {}) {
    const speed = o.speed ?? 3;
    this.alive = true;
    this.points.visible = true;
    for (let i = 0; i < n; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random();
      const sp = (o.spread ?? 1) * speed * (0.4 + 0.6 * r);
      this.pos[k * 3] = x + (Math.random() - 0.5) * 0.2;
      this.pos[k * 3 + 1] = y + (Math.random() - 0.5) * 0.2;
      this.pos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.2;
      this.vel[k * 3] = Math.cos(a) * sp;
      this.vel[k * 3 + 1] = (o.up ?? 1.5) * (0.5 + Math.random()) + Math.sin(a) * sp * 0.4;
      this.vel[k * 3 + 2] = Math.sin(a) * sp + (o.back ?? 0);
      this.col[k * 3] = color.r;
      this.col[k * 3 + 1] = color.g;
      this.col[k * 3 + 2] = color.b;
      this.life[k] = this.maxLife[k] = (o.life ?? 0.6) * (0.7 + Math.random() * 0.6);
      this.baseSize[k] = (o.size ?? 0.25) * (0.7 + Math.random() * 0.6);
      this.grav[k] = o.gravity ?? 6;
    }
  }

  update(dt: number) {
    if (!this.alive) return;
    let alive = false;
    const drag = Math.exp(-2.2 * dt);
    for (let k = 0; k < this.capacity; k++) {
      if (this.life[k] <= 0) {
        this.alpha[k] = 0;
        continue;
      }
      alive = true;
      this.life[k] -= dt;
      const t = Math.max(0, this.life[k] / this.maxLife[k]);
      this.vel[k * 3 + 1] -= this.grav[k] * dt;
      this.vel[k * 3] *= drag;
      this.vel[k * 3 + 2] *= drag;
      this.pos[k * 3] += this.vel[k * 3] * dt;
      this.pos[k * 3 + 1] += this.vel[k * 3 + 1] * dt;
      this.pos[k * 3 + 2] += this.vel[k * 3 + 2] * dt;
      this.alpha[k] = t * t * (3 - 2 * t);
      this.size[k] = this.baseSize[k] * (0.6 + 0.4 * t);
    }
    this.alive = alive;
    this.points.visible = alive;
    if (!alive) return;
    const g = this.points.geometry;
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('pcolor').needsUpdate = true;
    g.getAttribute('psize').needsUpdate = true;
    g.getAttribute('palpha').needsUpdate = true;
  }
}

interface Ring {
  mesh: Mesh;
  t: number;
  active: boolean;
  size: number;
}

export class Fx {
  readonly group = new Group();
  readonly sparks: ParticleSystem;
  readonly dust: ParticleSystem;
  private rings: Ring[] = [];
  private ringGeo = new RingGeometry(0.82, 1.0, 48);

  constructor(dot: Texture) {
    this.sparks = new ParticleSystem(360, dot, AdditiveBlending);
    this.dust = new ParticleSystem(160, dot, NormalBlending);
    this.group.add(this.sparks.points, this.dust.points);
    for (let i = 0; i < 3; i++) this.newRing();
  }

  private newRing(): Ring {
    const mat = new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false });
    const r: Ring = { mesh: new Mesh(this.ringGeo, mat), t: 0, active: false, size: 1 };
    r.mesh.renderOrder = 7;
    r.mesh.visible = false;
    this.rings.push(r);
    this.group.add(r.mesh);
    return r;
  }

  setScale(viewportPxHeight: number, fovDeg: number) {
    const s = viewportPxHeight / (2 * Math.tan((fovDeg * Math.PI) / 360));
    this.sparks.material.uniforms.scale.value = s;
    this.dust.material.uniforms.scale.value = s;
  }

  coin(x: number, y: number, z: number) {
    this.sparks.burst(x, y, z, 7, new Color(0xffd35a), { speed: 2.2, up: 1.4, life: 0.4, size: 0.16, gravity: 3 });
  }

  land(x: number, z: number, strong = 1) {
    this.dust.burst(x, 0.08, z + 0.2, Math.round(6 * strong), new Color(0xcfc6b8), { speed: 1.6 * strong, up: 0.6, life: 0.45, size: 0.3, gravity: 1.2, back: 3 });
  }

  slide(x: number, z: number) {
    this.dust.burst(x, 0.1, z + 0.3, 3, new Color(0xd6cdbf), { speed: 1.0, up: 0.5, life: 0.35, size: 0.26, gravity: 1, back: 4 });
  }

  impact(x: number, y: number, z: number) {
    this.sparks.burst(x, y, z, 26, new Color(0xffffff), { speed: 5, up: 2.5, life: 0.5, size: 0.2, gravity: 9 });
    this.dust.burst(x, 0.3, z, 14, new Color(0xbdb4a6), { speed: 3, up: 1.2, life: 0.7, size: 0.5, gravity: 2 });
  }

  puff(x: number, y: number, z: number) {
    this.dust.burst(x, y, z, 10, new Color(0xe9e3da), { speed: 2.4, up: 1.6, life: 0.6, size: 0.7, gravity: 0.5 });
  }

  gate(x: number, z: number, good: boolean) {
    const c = new Color(good ? 0x5ee08a : 0xff6a5f);
    this.sparks.burst(x, 1.6, z, good ? 34 : 16, c, { speed: good ? 4.2 : 2.6, up: 2.2, life: 0.75, size: 0.22, gravity: 4 });
    this.ring(x, 1.6, z, c);
  }

  /** Power-up eingesammelt: Funkenkranz und Ringwelle in seiner Farbe. */
  power(x: number, y: number, z: number, color: number) {
    const c = new Color(color);
    this.sparks.burst(x, y, z, 30, c, { speed: 3.6, up: 1.8, life: 0.6, size: 0.2, gravity: 2.5 });
    this.sparks.burst(x, y, z, 10, new Color(0xffffff), { speed: 2.2, up: 1.2, life: 0.45, size: 0.16, gravity: 1.5 });
    this.ring(x, y, z, c, 1.25);
  }

  /** Schild fängt einen Aufprall ab: Splitter in Blau und Weiß. */
  shieldBreak(x: number, y: number, z: number) {
    this.sparks.burst(x, y, z, 40, new Color(0x64d2ff), { speed: 5.5, up: 2.4, life: 0.65, size: 0.22, gravity: 6 });
    this.sparks.burst(x, y, z, 16, new Color(0xffffff), { speed: 4, up: 2, life: 0.4, size: 0.18, gravity: 5 });
    this.ring(x, y, z, new Color(0x64d2ff), 1.6);
    this.dust.burst(x, 0.4, z - 0.8, 12, new Color(0xe9e3da), { speed: 2.6, up: 1.4, life: 0.6, size: 0.6, gravity: 0.6 });
  }

  /** Combo-Stufe erreicht: goldener Kranz um die Figur, je höher die Stufe, desto mehr. */
  combo(x: number, z: number, level: number) {
    const gold = new Color(0xffd35a);
    this.sparks.burst(x, 1.2, z, 24 + level * 16, gold, { speed: 3.2 + level * 0.8, up: 3 + level * 0.5, life: 0.9, size: 0.22, gravity: 3.5 });
    this.sparks.burst(x, 1.2, z, 10 + level * 6, new Color(0xffffff), { speed: 2.5, up: 2.5, life: 0.6, size: 0.15, gravity: 2 });
    this.ring(x, 1.0, z, gold, 1.2 + level * 0.25);
  }

  /** Münz-Multiplikator: kleines Glitzern am Körper. */
  sparkle(x: number, y: number, z: number) {
    this.sparks.burst(x + (Math.random() - 0.5) * 0.7, y + 0.3 + Math.random() * 1.3, z + (Math.random() - 0.5) * 0.4, 1, new Color(0xffd35a), { speed: 0.4, up: 0.5, life: 0.5, size: 0.13, gravity: -0.4 });
  }

  /** Punkte-Booster: Leuchtspur an den Füßen, nach hinten gezogen. */
  trail(x: number, y: number, z: number) {
    this.sparks.burst(x + (Math.random() - 0.5) * 0.35, y + 0.15 + Math.random() * 0.5, z + 0.25, 1, new Color(0xbf5af2), { speed: 0.3, up: 0.1, life: 0.42, size: 0.2, gravity: 0, back: 7 });
  }

  private ring(x: number, y: number, z: number, c: Color, size = 1) {
    const r = this.rings.find((q) => !q.active) ?? this.newRing();
    (r.mesh.material as MeshBasicMaterial).color.copy(c);
    r.mesh.position.set(x, y, z);
    r.size = size;
    r.t = 0;
    r.active = true;
    r.mesh.visible = true;
  }

  update(dt: number) {
    this.sparks.update(dt);
    this.dust.update(dt);
    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt;
      const k = r.t / 0.55;
      if (k >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const s = (1.0 + k * 1.6) * r.size;
      r.mesh.scale.set(s, s, s);
      (r.mesh.material as MeshBasicMaterial).opacity = (1 - k) * (1 - k) * 0.9;
    }
  }
}
