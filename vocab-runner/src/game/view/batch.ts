// Viele gleiche Modelle mit einem Zeichenaufruf je Material. Für den Schatten genügt ein einfacher Körper.
import { DynamicDrawUsage, InstancedMesh, type BufferGeometry, type Material, type Matrix4 } from 'three';
import { CAST_MOVING } from './shadows';

export class Batch {
  readonly meshes: InstancedMesh[] = [];
  private used = 0;

  constructor(
    parts: [BufferGeometry, Material][],
    readonly capacity: number,
    /** Schattenkörper (ohne: kein Schatten) */
    cast?: BufferGeometry,
  ) {
    const all = cast ? [...parts, [cast, parts[0][1]] as const] : parts;
    all.forEach(([geo, mat], i) => {
      const m = new InstancedMesh(geo, mat, capacity);
      // alle Teile stehen an denselben Stellen: Matrizen gemeinsam benutzen
      if (i > 0) m.instanceMatrix = this.meshes[0].instanceMatrix;
      else m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      m.matrixAutoUpdate = false;
      if (cast && i === parts.length) m.layers.set(CAST_MOVING);
      this.meshes.push(m);
    });
  }
  begin() {
    this.used = 0;
  }
  add(m: Matrix4) {
    if (this.used < this.capacity) this.meshes[0].setMatrixAt(this.used++, m);
  }
  end() {
    for (const m of this.meshes) {
      m.count = this.used;
      m.visible = this.used > 0;
    }
    if (this.used) this.meshes[0].instanceMatrix.needsUpdate = true;
  }
}
