// Netz vereinfachen und verdichten (meshoptimizer). Aufgerufen von backen.py:
//   node netz.mjs einfach <ordner> <dreiecke>      vereinfacht roh.* → netz.*
//   node netz.mjs packen <ordner> <ziel>           schreibt die fertige Datei fürs Spiel
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

const [mode, dir, arg] = process.argv.slice(2);
const f32 = (n) => { const b = readFileSync(`${dir}/${n}`); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const u32 = (n) => { const b = readFileSync(`${dir}/${n}`); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

if (mode === 'einfach') {
  await MeshoptSimplifier.ready;
  const pos = f32('roh.pos');
  const att = f32('roh.att');
  const idx = u32('roh.idx');
  const wts = [...f32('roh.wgt')];
  const n = att.length / (pos.length / 3);
  const [out, err] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, att, n, wts, null, +arg * 3, 1, []);
  // unbenutzte Punkte entfernen
  const map = new Map();
  const ni = new Uint32Array(out.length);
  out.forEach((v, i) => { if (!map.has(v)) map.set(v, map.size); ni[i] = map.get(v); });
  const keep = new Uint32Array(map.size);
  for (const [v, k] of map) keep[k] = v;
  writeFileSync(`${dir}/netz.idx`, Buffer.from(ni.buffer));
  writeFileSync(`${dir}/netz.keep`, Buffer.from(keep.buffer));
  console.log(`${idx.length / 3} → ${ni.length / 3} Dreiecke, ${keep.length} Punkte, Abweichung ${err.toFixed(5)}`);
} else {
  await MeshoptEncoder.ready;
  const head = JSON.parse(readFileSync(`${dir}/kopf.json`, 'utf8'));
  let idx = u32('fertig.idx');
  const raw = readFileSync(`${dir}/fertig.vtx`);
  const stride = 24;
  const count = raw.length / stride;
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
  const vtx = new Uint8Array(unique * stride);
  for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) vtx.set(raw.subarray(i * stride, (i + 1) * stride), remap[i] * stride);
  const ev = MeshoptEncoder.encodeVertexBuffer(vtx, unique, stride);
  const ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint16Array(idx).buffer), idx.length, 2);
  const json = Buffer.from(JSON.stringify({ ...head, vertices: unique, indices: idx.length, vbytes: ev.length, ibytes: ei.length }));
  const pad = Buffer.alloc((4 - (json.length % 4)) % 4, 32);
  const h = Buffer.alloc(8);
  h.write('FIG1', 0, 'latin1');
  h.writeUInt32LE(json.length + pad.length, 4);
  const vp = Buffer.alloc((4 - (ev.length % 4)) % 4);
  writeFileSync(arg, Buffer.concat([h, json, pad, Buffer.from(ev), vp, Buffer.from(ei)]));
  console.log(`${arg.split('/').pop()}: ${unique} Punkte, ${idx.length / 3} Dreiecke, ${(8 + json.length + ev.length + ei.length) >> 10} kB`);
}
