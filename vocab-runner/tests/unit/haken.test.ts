// Verbindung zwischen Speicher und Oberfläche: Keine Änderung darf verloren gehen, egal wann sie kommt.
import { h, render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryKv } from '../../src/vocab/kv';
import { getState, initStore, updateSettings, useStore } from '../../src/vocab/store';

/** Gerade so viel DOM, wie Preact für einen Text in einem Kasten braucht. */
class FakeNode {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  nodeType = 1;
  data = '';
  constructor(readonly localName = '') {}
  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): FakeNode | null {
    const all = this.parentNode?.childNodes ?? [];
    return all[all.indexOf(this) + 1] ?? null;
  }
  insertBefore(n: FakeNode, before: FakeNode | null) {
    n.remove();
    n.parentNode = this;
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, n);
    return n;
  }
  remove() {
    if (this.parentNode) this.parentNode.childNodes = this.parentNode.childNodes.filter((c) => c !== this);
    this.parentNode = null;
  }
  removeAttribute() {}
  setAttribute() {}
  get text(): string {
    return this.data + this.childNodes.map((c) => c.text).join('');
  }
}
const fakeDocument = {
  createElement: (name: string) => new FakeNode(name),
  createElementNS: (_: string, name: string) => new FakeNode(name),
  createTextNode: (t: string) => Object.assign(new FakeNode(), { nodeType: 3, data: String(t) }),
};
const settle = () => new Promise((r) => setTimeout(r, 60));

describe('useStore', () => {
  let root: FakeNode;
  let drawn = 0;
  const Tempo = () => {
    drawn++;
    return h('p', null, useStore((s) => (s.ready ? s.profile.settings.tempo : 'lädt')));
  };
  beforeEach(async () => {
    vi.stubGlobal('document', { ...fakeDocument, addEventListener() {} });
    await initStore(memoryKv());
    root = new FakeNode('div');
    drawn = 0;
  });
  afterEach(() => {
    render(null, root as unknown as Element);
    vi.unstubAllGlobals();
  });

  it('zeigt Änderungen an, die direkt nach dem Zeichnen kommen (sonst bliebe die Seite beim Start leer)', async () => {
    render(h(Tempo, null), root as unknown as Element);
    expect(root.text).toBe('normal');
    updateSettings({ tempo: 'fast' }); // noch bevor der Browser das erste Bild gezeigt hat
    await settle();
    expect(root.text).toBe('fast');
  });

  it('zeichnet nur neu, wenn sich der Ausschnitt ändert, und meldet sich ab', async () => {
    render(h(Tempo, null), root as unknown as Element);
    await settle();
    const n = drawn;
    updateSettings({ haptics: false });
    await settle();
    expect(drawn).toBe(n);
    render(null, root as unknown as Element);
    updateSettings({ tempo: 'relaxed' });
    await settle();
    expect(drawn).toBe(n);
    expect(getState().profile.settings.tempo).toBe('relaxed');
  });
});
