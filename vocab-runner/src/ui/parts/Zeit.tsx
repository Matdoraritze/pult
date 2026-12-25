// Dauer eingeben: Stunden und Minuten zum Tippen, daneben Schritte zum Antippen.
import { useEffect, useState } from 'preact/hooks';

export function Duration(props: { value: number; min: number; max: number; step: number; onChange: (min: number) => void; label: string; hours?: boolean }) {
  const { value, min, max, step } = props;
  const hours = props.hours !== false;
  const show = (v: number) => (hours ? [String(Math.floor(v / 60)), String(v % 60)] : ['', String(v)]);
  const [text, setText] = useState(show(value));
  useEffect(() => setText(show(value)), [value, hours]);
  const set = (v: number) => {
    const next = Math.min(max, Math.max(min, Math.round(v)));
    setText(show(next));
    if (next !== value) props.onChange(next);
  };
  const digits = (s: string) => Number(s.replace(/\D/g, '').slice(0, 4)) || 0;
  const done = () => set(digits(text[0]) * 60 + digits(text[1]));
  const field = (i: 0 | 1, unit: string, name: string) => (
    <label class="dur-field">
      <input
        inputMode="numeric"
        autocomplete="off"
        value={text[i]}
        aria-label={`${props.label}, ${name}`}
        onFocus={(e) => e.currentTarget.select()}
        onInput={(e) => setText(i ? [text[0], e.currentTarget.value] : [e.currentTarget.value, text[1]])}
        onBlur={done}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <span>{unit}</span>
    </label>
  );
  // auf volle Schritte einrasten: 47 min → 50 min → 55 min
  const up = () => set((Math.floor(value / step) + 1) * step);
  const down = () => set((Math.ceil(value / step) - 1) * step);
  return (
    <div class="dur" role="group" aria-label={props.label}>
      <button type="button" aria-label={`${props.label}: weniger`} disabled={value <= min} onClick={down}>
        −
      </button>
      {hours && field(0, 'h', 'Stunden')}
      {field(1, 'min', 'Minuten')}
      <button type="button" aria-label={`${props.label}: mehr`} disabled={value >= max} onClick={up}>
        +
      </button>
    </div>
  );
}
