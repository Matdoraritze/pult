// Statistik: Rekord, Münzen, richtige/falsche Antworten, abgefragte Vokabeln, Bestenliste, Spielzähler, häufige Fehler.
import { useMemo, useState } from 'preact/hooks';
import { characterById } from '../../game/characters';
import { isMastered } from '../../vocab/srs';
import { resetStats, useStore } from '../../vocab/store';
import { answerKey } from '../../vocab/text';
import { Confirm, Screen, num, plural } from '../kit';
import { Avatar } from '../parts/Avatar';
import { back } from '../router';

/** So viele Läufe zeigt die Bestenliste zugeklappt. */
const TOP = 5;

const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` : `${num(m)} m`);
const day = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div class="row">
      <span class="row-main row-title">{label}</span>
      <span class="row-value tabular">{value}</span>
    </div>
  );
}

export function Stats() {
  const profile = useStore((s) => s.profile);
  const lists = useStore((s) => s.lists);
  const [confirm, setConfirm] = useState(false);
  const [all, setAll] = useState(false);

  const words = useMemo(() => {
    let asked = 0, mastered = 0, total = 0;
    for (const l of lists)
      for (const e of l.entries) {
        total++;
        if (e.stats && e.stats.seen > 0) asked++;
        if (isMastered(e)) mastered++;
      }
    return { asked, mastered, total };
  }, [lists]);

  const mistakes = useMemo(() => {
    const m = new Map<string, { prompt: string; answer: string; n: number; last: number }>();
    for (const r of profile.mistakes) {
      const k = `${answerKey(r.prompt)}\u0000${answerKey(r.correctAnswer)}`;
      const cur = m.get(k);
      if (cur) cur.n++;
      else m.set(k, { prompt: r.prompt, answer: r.correctAnswer, n: 1, last: r.at });
    }
    return [...m.values()].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 12);
  }, [profile.mistakes]);

  const answered = profile.correct + profile.wrong;
  const rate = answered ? Math.round((profile.correct / answered) * 100) : 0;
  const best = all ? profile.highscores : profile.highscores.slice(0, TOP);

  return (
    <Screen title="Statistik" back={() => back({ name: 'home' })} backLabel="Start">
      <div class="stat-hero">
        <div class="stat-card">
          <div class="k">Rekord</div>
          <div class="v">{num(profile.highscore)}</div>
        </div>
        <div class="stat-card">
          <div class="k">Münzen</div>
          <div class="v coin-v">
            <i class="coin" />
            {num(profile.coins)}
          </div>
        </div>
        <div class="stat-card wide">
          <div class="k">Antworten</div>
          <div class="v">
            {answered ? `${rate} %` : '–'}
            <span class="v-sub">{answered ? ' richtig' : ''}</span>
          </div>
          <div class="bar" aria-hidden="true">
            <i style={`width:${answered ? (profile.correct / answered) * 100 : 0}%;background:var(--green)`} />
            <i style={`width:${answered ? (profile.wrong / answered) * 100 : 0}%;background:var(--red)`} />
          </div>
          <div class="legend-row">
            <span>
              <i class="dot" style="background:var(--green)" />
              <b>{num(profile.correct)}</b> richtig
            </span>
            <span>
              <i class="dot" style="background:var(--red)" />
              <b>{num(profile.wrong)}</b> falsch
            </span>
          </div>
        </div>
        <div class="stat-card">
          <div class="k">Abgefragte Vokabeln</div>
          <div class="v">{num(words.asked)}</div>
          <div class="k-sub">von {num(words.total)}</div>
        </div>
        <div class="stat-card">
          <div class="k">Sicher gelernt</div>
          <div class="v">{num(words.mastered)}</div>
          <div class="k-sub">mehrfach richtig</div>
        </div>
      </div>

      <h2 class="section-title">Bestenliste</h2>
      {best.length ? (
        <div class="group">
          <ol class="board">
            {best.map((h, i) => (
              <li class="row" key={i}>
                <span class={`board-rank${i < 3 ? ` r${i + 1}` : ''}`}>{i + 1}</span>
                <Avatar look={characterById(h.character).look} size={38} />
                <span class="row-main">
                  <span class="row-title tabular">{num(h.score)}</span>
                  <span class="row-sub">{h.at ? `${day(h.at)} · ${distance(h.distance)} · ${h.correct} richtig` : 'Früherer Rekord'}</span>
                </span>
              </li>
            ))}
          </ol>
          {profile.highscores.length > TOP && (
            <button class="row board-more" onClick={() => setAll(!all)}>
              {all ? 'Weniger anzeigen' : `Alle ${profile.highscores.length} anzeigen`}
            </button>
          )}
        </div>
      ) : (
        <p class="section-note">Nach der ersten Runde stehen hier deine besten Läufe.</p>
      )}

      <h2 class="section-title">Spiele</h2>
      <div class="group">
        <Row label="Runden gespielt" value={num(profile.gamesPlayed)} />
        <Row label="Weitester Lauf" value={distance(profile.bestDistance)} />
        <Row label="Gesamtstrecke" value={distance(profile.totalDistance)} />
        <Row label="Beste Serie" value={plural(profile.bestStreak, 'Antwort', 'Antworten')} />
        <Row label="Combo-Stufen" value={num(profile.combos)} />
        <Row label="Power-ups eingesammelt" value={num(profile.powerups)} />
        <Row label="Vom Schild gerettet" value={`${num(profile.shieldSaves)}×`} />
        <Row label="Münzen gesammelt" value={num(profile.coinsCollected)} />
      </div>

      <h2 class="section-title">Häufige Fehler</h2>
      {mistakes.length ? (
        <ul class="answer-list mistakes">
          {mistakes.map((m, i) => (
            <li key={i}>
              <span class="pair">
                <span>
                  {m.prompt} <span class="muted">=</span> {m.answer}
                </span>
              </span>
              <span class="row-value tabular">{m.n}×</span>
            </li>
          ))}
        </ul>
      ) : (
        <p class="section-note">Noch keine Fehler – oder noch nicht gespielt.</p>
      )}

      <button class="btn btn-danger btn-block section-gap" onClick={() => setConfirm(true)} disabled={!profile.gamesPlayed && !answered}>
        Statistik zurücksetzen
      </button>
      <p class="section-note center">Münzen, Figuren, Erfolge und Vokabellisten bleiben erhalten.</p>
      <Confirm
        open={confirm}
        title="Statistik zurücksetzen?"
        text="Rekord, Bestenliste, Zähler, Fehlerliste und der Lernstand aller Vokabeln werden gelöscht. Münzen, Figuren, Erfolge und Listen bleiben."
        confirm="Zurücksetzen"
        danger
        onConfirm={resetStats}
        onClose={() => setConfirm(false)}
      />
    </Screen>
  );
}
