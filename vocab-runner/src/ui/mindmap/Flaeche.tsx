// Zeichenfläche einer Mindmap: verschieben, zoomen, Knoten auswählen und ziehen. Knoten sind echte Schaltflächen (Text
// bleibt scharf, Bildschirmleser und Tastatur finden sie), die Linien liegen als SVG dahinter.
import { memo } from 'preact/compat';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Ref } from 'preact';
import { forgetWidths, measure, rgbOf } from '../../mindmap/bild';
import { linkPath, layout, neighbour, styleOf, type Box, type Layout } from '../../mindmap/layout';
import { PALETTE, branchOf, childrenOf, type MindMap } from '../../mindmap/mindmap';
import { isCalm } from '../bewegung';

export interface Handle {
  /** Alles zeigen */
  fit(): void;
  /** Knoten ins Bild holen, falls er am Rand oder außerhalb liegt */
  show(id: string): void;
  zoom(by: number): void;
}

interface Props {
  map: MindMap;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onMove: (id: string, at: { x: number; y: number }) => void;
  onInto: (id: string, parent: string) => void;
  onKey: (e: KeyboardEvent, id: string) => void;
  handle: Ref<Handle>;
  /** Platz, den Leisten oben und unten verdecken */
  inset: { top: number; bottom: number };
}

interface View {
  x: number;
  y: number;
  k: number;
}
const MIN = 0.12;
const MAX = 2.5;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => 1 - (1 - t) ** 3;
type Pos = Map<string, { x: number; y: number }>;

export function Flaeche(props: Props) {
  const { map, selected } = props;
  const host = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const paths = useRef(new Map<string, SVGPathElement>());
  const view = useRef<View>({ x: 0, y: 0, k: 1 });
  const pos = useRef<Pos>(new Map());
  const box = useRef<Layout>(null!);
  const live = useRef(props);
  live.current = props;
  const [target, setTarget] = useState<string | null>(null);
  const [fonts, setFonts] = useState(0);

  // Mit den richtigen Schriften noch einmal messen
  useEffect(() => {
    let alive = true;
    Promise.all(["680 18px 'Bricolage Grotesque Variable'", "600 15px 'Inter Variable'"].map((f) => document.fonts.load(f)))
      .then(() => {
        forgetWidths();
        if (alive) setFonts(1);
      })
      .catch(() => {});
    return () => void (alive = false);
  }, []);

  const l = (box.current = useLayout(map, fonts));

  // ---------------------------------------------------------------- Zeichnen

  const paint = (only?: ReadonlySet<string>) => {
    const { boxes } = box.current;
    for (const [id, b] of boxes) {
      const p = pos.current.get(id) ?? b;
      if (!only || only.has(id)) {
        const el = els.current.get(id);
        if (el) el.style.transform = `translate(${p.x - b.w / 2}px, ${p.y - b.h / 2}px)`;
      }
      const up = b.node.parent;
      if (!up || (only && !only.has(id))) continue;
      const a = boxes.get(up);
      const path = paths.current.get(id);
      if (a && path) path.setAttribute('d', linkPath({ ...a, ...pos.current.get(up) }, { ...b, ...p }, live.current.map.lines));
    }
  };
  const place = () => {
    const { x, y, k } = view.current;
    if (plane.current) plane.current.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
  };

  // Neue Anordnung: Knoten wandern an ihren Platz, neue wachsen aus dem übergeordneten heraus
  const running = useRef(0);
  const settled = useRef(false);
  useLayoutEffect(() => {
    cancelAnimationFrame(running.current);
    const from: Pos = new Map();
    for (const [id, b] of l.boxes) from.set(id, pos.current.get(id) ?? (settled.current ? pos.current.get(b.node.parent ?? '') : undefined) ?? b);
    const still = [...l.boxes].every(([id, b]) => Math.abs(from.get(id)!.x - b.x) + Math.abs(from.get(id)!.y - b.y) < 0.5);
    const end = () => {
      pos.current = new Map([...l.boxes].map(([id, b]) => [id, { x: b.x, y: b.y }]));
      paint();
    };
    if (still || !settled.current || isCalm() || drag.current) {
      settled.current = true;
      end();
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 300);
      if (t >= 1) return end();
      const e = ease(Math.max(0, t));
      pos.current = new Map([...l.boxes].map(([id, b]) => [id, { x: from.get(id)!.x + (b.x - from.get(id)!.x) * e, y: from.get(id)!.y + (b.y - from.get(id)!.y) * e }]));
      paint();
      running.current = requestAnimationFrame(step);
    };
    step(t0);
    return () => cancelAnimationFrame(running.current);
  }, [l]);

  // ---------------------------------------------------------------- Blick

  const flight = useRef(0);
  const fly = (to: View, ms = 340) => {
    cancelAnimationFrame(flight.current);
    if (ms <= 0 || isCalm()) {
      view.current = to;
      place();
      return;
    }
    const from = { ...view.current };
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      const e = ease(t);
      const k = from.k * (to.k / from.k) ** e;
      view.current = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k };
      place();
      if (t < 1) flight.current = requestAnimationFrame(step);
    };
    step(t0);
  };
  const room = () => {
    const r = host.current!.getBoundingClientRect();
    const { top, bottom } = live.current.inset;
    return { w: r.width, h: r.height, top, bottom, midX: r.width / 2, midY: top + (r.height - top - bottom) / 2 };
  };
  /** Alles zeigen; least: nicht kleiner als so */
  const fitView = (least = MIN): View => {
    const { x0, x1, y0, y1 } = box.current;
    const r = room();
    const k = clamp(Math.min((r.w - 32) / (x1 - x0), (r.h - r.top - r.bottom - 24) / (y1 - y0)), least, 1.1);
    // Passt nicht alles hinein, steht der Hauptbegriff in der Mitte
    const all = k * (x1 - x0) <= r.w && k * (y1 - y0) <= r.h - r.top - r.bottom;
    return { k, x: r.midX - (all ? k * ((x0 + x1) / 2) : 0), y: r.midY - (all ? k * ((y0 + y1) / 2) : 0) };
  };
  const zoomAt = (px: number, py: number, by: number, ms = 0) => {
    const v = view.current;
    const k = clamp(v.k * by, MIN, MAX);
    fly({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k }, ms);
  };
  const show = (id: string) => {
    const b = box.current.boxes.get(id);
    if (!b || !host.current) return;
    const r = room();
    const v = view.current;
    const k = Math.max(v.k, 0.62);
    let x = r.midX - (r.midX - v.x) * (k / v.k);
    let y = r.midY - (r.midY - v.y) * (k / v.k);
    const [l0, r0, t0, b0] = [x + (b.x - b.w / 2) * k, x + (b.x + b.w / 2) * k, y + (b.y - b.h / 2) * k, y + (b.y + b.h / 2) * k];
    if (l0 < 16) x += 16 - l0;
    else if (r0 > r.w - 16) x -= r0 - r.w + 16;
    if (t0 < r.top + 14) y += r.top + 14 - t0;
    else if (b0 > r.h - r.bottom - 14) y -= b0 - (r.h - r.bottom - 14);
    if (x !== v.x || y !== v.y || k !== v.k) fly({ x, y, k });
  };
  useImperativeHandle(props.handle, () => ({ fit: () => fly(fitView()), show, zoom: (by) => zoomAt(room().midX, room().midY, by, 200) }), []);

  // Erster Blick: alles, aber auf kleinen Bildschirmen nicht unlesbar klein
  const seen = useRef(false);
  useLayoutEffect(() => {
    if (seen.current && !fonts) return;
    if (!seen.current || !touched.current) fly(fitView(0.58), 0);
    seen.current = true;
  }, [fonts]);
  useEffect(() => {
    let w = host.current!.clientWidth;
    let h = host.current!.clientHeight;
    const o = new ResizeObserver(() => {
      const el = host.current;
      if (!el || (el.clientWidth === w && el.clientHeight === h)) return;
      // Mitte bleibt Mitte (Gerät gedreht, Fenster geändert)
      if (!touched.current) fly(fitView(0.58), 0);
      else {
        view.current = { ...view.current, x: view.current.x + (el.clientWidth - w) / 2, y: view.current.y + (el.clientHeight - h) / 2 };
        place();
      }
      w = el.clientWidth;
      h = el.clientHeight;
    });
    o.observe(host.current!);
    return () => {
      o.disconnect();
      cancelAnimationFrame(flight.current);
      cancelAnimationFrame(running.current);
    };
  }, []);

  // ---------------------------------------------------------------- Finger und Maus

  const touched = useRef(false);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ id: string; ids: Set<string>; from: Pos; dx: number; dy: number } | null>(null);
  const hand = useRef<{ mode: 'tap' | 'pan' | 'pinch' | 'move'; x: number; y: number; id: string | null; mouse: boolean; vx: number; vy: number; at: number } | null>(null);
  /** Nach dem Ziehen kommt noch ein Klick – der zählt nicht */
  const swallow = useRef(0);
  const into = useRef<string | null>(null);
  const local = (e: { clientX: number; clientY: number }) => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const nodeAt = (e: Event) => (e.target as Element).closest?.<HTMLElement>('[data-knoten]')?.dataset.knoten ?? null;

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button > 1) return;
    cancelAnimationFrame(flight.current);
    const p = local(e);
    fingers.current.set(e.pointerId, p);
    if (fingers.current.size === 1) hand.current = { mode: 'tap', ...p, id: nodeAt(e), mouse: e.pointerType === 'mouse', vx: 0, vy: 0, at: e.timeStamp };
    else if (fingers.current.size === 2 && hand.current) {
      if (drag.current) endMove(false);
      hand.current.mode = 'pinch';
      host.current!.classList.add('zieht');
    }
  };
  const move = (e: PointerEvent) => {
    const old = fingers.current.get(e.pointerId);
    const h = hand.current;
    if (!old || !h) return;
    const p = local(e);
    if (h.mode === 'tap') {
      if (Math.hypot(p.x - h.x, p.y - h.y) < (h.mouse ? 4 : 9)) return;
      host.current!.setPointerCapture(e.pointerId);
      host.current!.classList.add('zieht');
      touched.current = true;
      const b = h.id ? box.current.boxes.get(h.id) : null;
      // Mit der Maus lässt sich jeder Knoten greifen; mit dem Finger erst, wenn er ausgewählt ist – sonst verschöbe man
      // beim Umsehen ständig etwas aus Versehen
      if (b && b.depth > 0 && (h.mouse || h.id === live.current.selected)) {
        h.mode = 'move';
        const ids = branchOf(live.current.map, h.id!);
        drag.current = { id: h.id!, ids, from: new Map(pos.current), dx: 0, dy: 0 };
        if (h.id !== live.current.selected) live.current.onSelect(h.id);
      } else h.mode = 'pan';
    }
    if (h.mode === 'pan') {
      view.current = { ...view.current, x: view.current.x + p.x - old.x, y: view.current.y + p.y - old.y };
      const dt = Math.max(1, e.timeStamp - h.at);
      h.vx = h.vx * 0.6 + ((p.x - old.x) / dt) * 0.4;
      h.vy = h.vy * 0.6 + ((p.y - old.y) / dt) * 0.4;
      h.at = e.timeStamp;
      place();
    } else if (h.mode === 'move' && drag.current) {
      const d = drag.current;
      d.dx += (p.x - old.x) / view.current.k;
      d.dy += (p.y - old.y) / view.current.k;
      for (const id of d.ids) {
        const f = d.from.get(id);
        if (f) pos.current.set(id, { x: f.x + d.dx, y: f.y + d.dy });
      }
      paint(d.ids);
      const mx = (p.x - view.current.x) / view.current.k;
      const my = (p.y - view.current.y) / view.current.k;
      let over: string | null = null;
      for (const [id, b] of box.current.boxes) if (!d.ids.has(id) && id !== box.current.boxes.get(d.id)?.node.parent && Math.abs(mx - b.x) < b.w / 2 && Math.abs(my - b.y) < b.h / 2) over = id;
      if (over !== into.current) setTarget((into.current = over));
    } else if (h.mode === 'pinch' && fingers.current.size >= 2) {
      const [id2, other] = [...fingers.current].find(([id]) => id !== e.pointerId)!;
      void id2;
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      const after = Math.hypot(p.x - other.x, p.y - other.y);
      const v = view.current;
      const k = clamp((v.k * after) / Math.max(1, before), MIN, MAX);
      const [ox, oy, nx, ny] = [(old.x + other.x) / 2, (old.y + other.y) / 2, (p.x + other.x) / 2, (p.y + other.y) / 2];
      view.current = { k, x: nx - ((ox - v.x) * k) / v.k, y: ny - ((oy - v.y) * k) / v.k };
      touched.current = true;
      place();
    }
    fingers.current.set(e.pointerId, p);
  };
  const endMove = (keep: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const goal = into.current;
    setTarget((into.current = null));
    const b = box.current.boxes.get(d.id);
    if (!keep || !b) {
      pos.current = d.from;
      paint();
      return;
    }
    if (goal) return live.current.onInto(d.id, goal);
    const up = pos.current.get(b.node.parent!)!;
    const me = pos.current.get(d.id)!;
    live.current.onMove(d.id, { x: me.x - up.x, y: me.y - up.y });
  };
  const up = (e: PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const h = hand.current;
    if (!h) return;
    if (h.mode !== 'tap') swallow.current = performance.now();
    if (h.mode === 'move') endMove(e.type === 'pointerup');
    if (h.mode === 'pan' && e.type === 'pointerup' && !h.mouse && e.timeStamp - h.at < 60 && Math.hypot(h.vx, h.vy) > 0.25 && !isCalm()) {
      // Ausrollen
      const v = view.current;
      fly({ ...v, x: v.x + clamp(h.vx, -3, 3) * 190, y: v.y + clamp(h.vy, -3, 3) * 190 }, 620);
    }
    if (fingers.current.size === 1) {
      const [p] = [...fingers.current.values()];
      hand.current = { ...h, mode: 'pan', ...p, vx: 0, vy: 0, at: e.timeStamp };
    } else if (!fingers.current.size) {
      hand.current = null;
      host.current?.classList.remove('zieht');
    }
  };

  useEffect(() => {
    const el = host.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      touched.current = true;
      const p = local(e);
      const unit = e.deltaMode === 1 ? 32 : 1;
      // Zoomgeste am Trackpad kommt als Strg + Rad; ein Mausrad rastet in großen, geraden Schritten
      const notch = !e.deltaX && Math.abs(e.deltaY) * unit >= 60 && Number.isInteger(e.deltaY);
      if (e.ctrlKey || e.metaKey || notch) zoomAt(p.x, p.y, Math.exp(-e.deltaY * unit * (notch ? 0.0016 : 0.01)));
      else {
        cancelAnimationFrame(flight.current);
        view.current = { ...view.current, x: view.current.x - e.deltaX * unit, y: view.current.y - e.deltaY * unit };
        place();
      }
    };
    // Safari am Mac meldet die Zoomgeste anders
    let scale = 1;
    const gesture = (e: Event & { scale?: number; clientX?: number; clientY?: number }) => {
      e.preventDefault();
      if (e.type === 'gesturestart' || fingers.current.size) return void (scale = e.scale ?? 1);
      const p = local({ clientX: e.clientX ?? 0, clientY: e.clientY ?? 0 });
      zoomAt(p.x, p.y, (e.scale ?? 1) / scale);
      scale = e.scale ?? 1;
    };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('gesturestart', gesture, { passive: false });
    el.addEventListener('gesturechange', gesture, { passive: false });
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('gesturestart', gesture);
      el.removeEventListener('gesturechange', gesture);
    };
  }, []);

  const click = (e: MouseEvent) => {
    if (performance.now() - swallow.current < 60) return;
    const id = nodeAt(e);
    if (!id) return props.onSelect(null);
    // Ein Tipper wählt aus, der nächste öffnet
    if (id === selected) props.onOpen(id);
    else props.onSelect(id);
  };
  const key = (e: KeyboardEvent) => {
    const id = nodeAt(e);
    if (!id) return;
    const dir = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[e.key as 'ArrowLeft'];
    if (dir) {
      e.preventDefault();
      const next = neighbour(box.current, id, dir);
      if (!next) return;
      props.onSelect(next);
      els.current.get(next)?.focus({ preventScroll: true });
      show(next);
    } else props.onKey(e, id);
  };

  const root = map.nodes.find((n) => n.parent === null)!.id;
  const focusable = selected && l.boxes.has(selected) ? selected : root;
  const twin = selected ? branchOf(map, selected) : null;
  return (
    <div class={`mm-flaeche${selected ? ' gewaehlt' : ''}`} ref={host} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click} onKeyDown={key} onDblClick={(e) => !nodeAt(e) && zoomAt(local(e).x, local(e).y, 1.6, 220)} role="group" aria-label={`Mindmap ${map.name}. Mit den Pfeiltasten von Knoten zu Knoten.`}>
      <div class="mm-ebene" ref={plane}>
        <svg class="mm-linien" width="1" height="1" aria-hidden="true">
          {l.edges.map((e) => (
            <path key={e.to} ref={(el) => void (el ? paths.current.set(e.to, el) : paths.current.delete(e.to))} stroke={PALETTE[e.color].hex} stroke-width={e.width} class={twin && !twin.has(e.to) ? 'fern' : undefined} />
          ))}
        </svg>
        {[...l.boxes.values()].map((b) => (
          <Knoten key={b.node.id} b={b} on={b.node.id === selected} ziel={b.node.id === target} tab={b.node.id === focusable} kids={childrenOf(map, b.node.id).length} els={els.current} />
        ))}
      </div>
    </div>
  );
}

function useLayout(map: MindMap, fonts: number): Layout {
  const memo = useRef<{ nodes: unknown; lines: unknown; fonts: number; l: Layout } | null>(null);
  if (!memo.current || memo.current.nodes !== map.nodes || memo.current.lines !== map.lines || memo.current.fonts !== fonts) memo.current = { nodes: map.nodes, lines: map.lines, fonts, l: layout(map, measure) };
  return memo.current.l;
}

interface KnotenProps {
  b: Box;
  on: boolean;
  ziel: boolean;
  tab: boolean;
  kids: number;
  els: Map<string, HTMLElement>;
}
const Knoten = memo(
  function Knoten({ b, on, ziel, tab, kids, els }: KnotenProps) {
    const s = styleOf(b.depth);
    const { node } = b;
    const label = [node.text, node.note, kids ? `${kids} ${kids === 1 ? 'Unterpunkt' : 'Unterpunkte'}${node.folded ? ', eingeklappt' : ''}` : '', node.unsure ? 'bitte prüfen' : ''].filter(Boolean).join(' – ');
    return (
      <button
        type="button"
        ref={(el) => void (el ? els.set(node.id, el) : els.delete(node.id))}
        data-knoten={node.id}
        class={`mm-knoten t${Math.min(b.depth, 2)}${on ? ' an' : ''}${ziel ? ' ziel' : ''}`}
        style={{ '--ast': PALETTE[b.color].hex, '--ast-rgb': rgbOf(PALETTE[b.color].hex), width: `${b.w}px`, height: `${b.h}px`, padding: `${s.padY}px 0` }}
        tabIndex={tab ? 0 : -1}
        aria-label={label}
        aria-pressed={on ? 'true' : 'false'}
      >
        {b.lines.map((t, i) => (
          <b key={i}>{t}</b>
        ))}
        {b.note.length > 0 && (
          <span>
            {b.note.map((t, i) => (
              <i key={i}>{t}</i>
            ))}
          </span>
        )}
        {node.unsure && <em class="mm-frage">?</em>}
        {b.hidden > 0 && <em class={`mm-mehr ${b.side < 0 ? 'links' : 'rechts'}`}>+{b.hidden}</em>}
      </button>
    );
  },
  (a, b) =>
    a.on === b.on &&
    a.ziel === b.ziel &&
    a.tab === b.tab &&
    a.kids === b.kids &&
    a.b.w === b.b.w &&
    a.b.h === b.b.h &&
    a.b.depth === b.b.depth &&
    a.b.color === b.b.color &&
    a.b.side === b.b.side &&
    a.b.hidden === b.b.hidden &&
    a.b.node.unsure === b.b.node.unsure &&
    a.b.node.text === b.b.node.text &&
    a.b.node.note === b.b.node.note &&
    a.b.lines.length === b.b.lines.length,
);

/** Kleines Abbild für Übersicht und Vorschau. titles: Hauptbegriff und Äste sind beschriftet */
export function MiniMap({ map, titles }: { map: Pick<MindMap, 'nodes' | 'lines'>; titles?: boolean }) {
  const l = layout(map, measure);
  const boxes = [...l.boxes.values()].slice(0, 160);
  const known = new Set(boxes.map((b) => b.node.id));
  const pad = 14;
  return (
    <svg class="mm-mini" viewBox={`${l.x0 - pad} ${l.y0 - pad} ${l.x1 - l.x0 + 2 * pad} ${l.y1 - l.y0 + 2 * pad}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {l.edges.map((e) => known.has(e.to) && <path key={e.to} d={linkPath(l.boxes.get(e.from)!, l.boxes.get(e.to)!, map.lines)} stroke={PALETTE[e.color].hex} stroke-width={e.width * 1.7} fill="none" />)}
      {boxes.map((b) => (
        <rect key={b.node.id} class={`t${Math.min(b.depth, 2)}`} x={b.x - b.w / 2} y={b.y - b.h / 2} width={b.w} height={b.h} rx={b.depth === 0 ? 30 : 14} style={{ '--ast': PALETTE[b.color].hex, '--ast-rgb': rgbOf(PALETTE[b.color].hex) }} />
      ))}
      {titles &&
        boxes
          .filter((b) => b.depth < 2)
          .map((b) =>
            b.lines.map((t, i) => (
              <text key={`${b.node.id}${i}`} class={`t${b.depth}`} x={b.x} y={b.y - (b.lines.length / 2 - i - 0.5) * styleOf(b.depth).text.line}>
                {t}
              </text>
            )),
          )}
    </svg>
  );
}
