// Eigene Zeichnungen der Oberfläche. Alle stammen aus der Spielwelt: das Tor mit rundem Bogen und die drei Spuren.
// Jede Fläche nimmt ihre Farbe aus dem Ton des Bereichs (--tone, --tone-deep), damit sie hell und dunkel passt.
import type { JSX } from 'preact';

/** Markenzeichen: das Tor mit den drei Spuren, wie auf dem App-Symbol */
export const Mark = ({ size = 36 }: { size?: number }) => (
  <svg class="mark" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
    <path d="M4 24a20 20 0 0 1 40 0v14a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6Z" fill="#ff6a3d" />
    <path d="M14.5 44V24a9.5 9.5 0 0 1 19 0v20Z" fill="#10282b" />
    <path d="m24 26-5.6 18h-3.9v-1Zm0 0 5.6 18h3.9v-1Z" fill="#ff6a3d" opacity=".9" />
    <path d="m24 24 1.6 20h-3.2Z" fill="#fff" />
  </svg>
);

/** Umriss eines Tors: gerade Seiten, oben ein Halbkreis */
const gate = (x: number, y: number, w: number, h: number) => `M${x} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}Z`;

const art = (children: JSX.Element | JSX.Element[], cls = '') => (
  <svg class={`art${cls ? ` ${cls}` : ''}`} viewBox="0 0 160 132" aria-hidden="true" preserveAspectRatio="xMidYMax meet">
    {children}
  </svg>
);

/** Prüfung: Bogen vor dem Tor, abgehakt bis auf die letzte Zeile, daneben die Uhr */
export const ArtExam = () =>
  art([
    <path d={gate(26, 6, 108, 126)} fill="#fff" opacity=".13" />,
    <path d={gate(42, 22, 76, 110)} fill="#fff" opacity=".14" />,
    <g class="art-lift">
      <rect x="51" y="42" width="62" height="82" rx="8" fill="#fff" />
      {[58, 76, 94].map((y, i) => (
        <>
          <rect x="60" y={y - 6} width="13" height="13" rx="4" fill={i < 2 ? '#ff6a3d' : '#d9e6e4'} />
          {i < 2 && <path d={`m63 ${y + 0.6} 2.6 2.6 4.6-5`} fill="none" stroke="#10282b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />}
          <path d={`M79 ${y}h${i === 1 ? 17 : 24}`} stroke="#10282b" stroke-opacity={i < 2 ? 0.75 : 0.25} stroke-width="4" stroke-linecap="round" />
        </>
      ))}
      <path d="M60 111h22" stroke="#10282b" stroke-opacity=".25" stroke-width="4" stroke-linecap="round" />
    </g>,
    <g>
      <circle cx="119" cy="106" r="19" fill="#f2b01e" />
      <circle cx="119" cy="106" r="13.5" fill="#fff" />
      <path class="art-hand" d="M119 106v-8.5M119 106l6 3.5" stroke="#10282b" stroke-width="3" stroke-linecap="round" fill="none" />
    </g>,
  ]);

/** Mündliche Prüfung: Aus dem Tor kommt eine Sprechblase, darin die eigene Stimme */
export const ArtOral = () =>
  art([
    <path d={gate(16, 6, 108, 126)} fill="#fff" opacity=".13" />,
    <path d={gate(32, 22, 76, 110)} fill="#fff" opacity=".14" />,
    <g class="art-lift">
      <path d="M52 44h72a14 14 0 0 1 14 14v26a14 14 0 0 1-14 14H76L58 114V98h-6a14 14 0 0 1-14-14V58a14 14 0 0 1 14-14Z" fill="#fff" />
      {[
        [58, 8],
        [70, 20],
        [82, 32],
        [94, 18],
        [106, 26],
        [118, 10],
      ].map(([x, h], i) => (
        <rect class={`art-bar b${i}`} x={x - 3} y={71 - h / 2} width="6" height={h} rx="3" fill={i === 2 || i === 4 ? '#ff6a3d' : '#5b45b8'} />
      ))}
    </g>,
  ]);

/** Quiz: drei Tore nebeneinander wie auf der Strecke, das mittlere leuchtet */
export const ArtQuiz = () =>
  art([
    <path d="M80 62 6 132h30Zm0 0 74 70h-30Zm0 0-12 70h24Z" fill="#fff" opacity=".12" />,
    <path d={gate(12, 58, 36, 60)} fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="8" />,
    <path d={gate(112, 58, 36, 60)} fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="8" />,
    <g class="art-lift">
      <path d={gate(52, 26, 56, 98)} fill="#ff6a3d" />
      <path d={gate(63, 38, 34, 86)} fill="#fff" />
      <path d="m71.5 82 6.5 6.5 11-13" fill="none" stroke="#10282b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
    </g>,
  ]);

/** Fehlerliste: Die Spur läuft zurück durchs Tor – noch einmal versuchen */
export const ArtRepeat = () =>
  art([
    <path d={gate(60, 14, 84, 118)} fill="#10282b" opacity=".1" />,
    <path d={gate(76, 34, 52, 98)} fill="#10282b" opacity=".88" />,
    <path class="art-loop" d="M102 116V92a30 30 0 0 0-60 0v16" fill="none" stroke="#ff6a3d" stroke-width="12" stroke-linecap="round" />,
    <path d="m27 96 15 17 15-17" fill="none" stroke="#ff6a3d" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />,
  ]);

/** Lernkarten: ein Stapel im Bogen des Tors, die oberste dreht sich gerade um */
export const ArtCards = () =>
  art([
    <path d={gate(26, 14, 84, 118)} fill="var(--tone)" opacity=".14" />,
    <rect x="42" y="50" width="62" height="78" rx="10" fill="var(--tone)" opacity=".5" transform="rotate(-9 73 128)" />,
    <rect x="48" y="46" width="62" height="78" rx="10" fill="var(--tone)" />,
    <g class="art-lift">
      <path d="M66 38a8 8 0 0 1 9-8l44 5.600a8 8 0 0 1 7 8l-1 62a8 8 0 0 1-8.6 8l-44-4.200a8 8 0 0 1-7.4-8Z" fill="#fff" />
      <path d="M80 54l30 3.400M80 66l20 2.2" stroke="#10282b" stroke-opacity=".28" stroke-width="5" stroke-linecap="round" />
      <path d="m82 87 7.5 8 14-15" fill="none" stroke="#ff6a3d" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
    </g>,
  ]);

/** Mindmap: drei Spuren gehen vom Begriff in der Mitte aus */
export const ArtMap = () =>
  art([
    <path d="M58 82C84 82 82 40 112 40M58 82h56M58 82c26 0 24 40 54 40" fill="none" stroke="var(--tone)" stroke-width="7" stroke-linecap="round" />,
    <rect x="14" y="62" width="58" height="40" rx="20" fill="var(--tone)" />,
    <path d="M30 82h26" stroke="#fff" stroke-width="6" stroke-linecap="round" />,
    <g class="art-lift">
      <rect x="104" y="24" width="50" height="30" rx="15" fill="#fff" />
      <path d="M118 39h22" stroke="#ff6a3d" stroke-width="5" stroke-linecap="round" />
    </g>,
    <g>
      <rect x="110" y="67" width="44" height="30" rx="15" fill="#fff" />
      <path d="M124 82h16" stroke="#10282b" stroke-opacity=".35" stroke-width="5" stroke-linecap="round" />
    </g>,
    <g class="art-sink">
      <rect x="104" y="108" width="50" height="24" rx="12" fill="#fff" />
      <path d="M118 120h22" stroke="#10282b" stroke-opacity=".35" stroke-width="5" stroke-linecap="round" />
    </g>,
  ]);

/** Leere Seite: offenes Tor, dahinter laufen die Spuren weiter */
export const ArtGate = ({ children }: { children?: JSX.Element }) => (
  <svg class="art-gate" viewBox="0 0 120 104" width="120" height="104" aria-hidden="true">
    <path d={gate(14, 2, 92, 102)} fill="var(--tone)" />
    <path d={gate(30, 18, 60, 86)} fill="var(--tone-soft)" />
    <path d={gate(30, 18, 60, 86)} fill="var(--bg-elev)" opacity=".55" />
    <path d="M60 58 36 104h9Zm0 0 24 46h-9Zm0 0-5 46h10Z" fill="var(--tone)" opacity=".55" />
    {children}
  </svg>
);
