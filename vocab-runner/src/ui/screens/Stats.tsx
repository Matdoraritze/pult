// Statistik: Rekord, Münzen, richtige/falsche Antworten, abgefragte Vokabeln, häufige Fehler.
import { useMemo, useState } from 'preact/hooks';
import { isMastered } from '../../vocab/srs';
import { resetStats, useStore } from '../../vocab/store';
import { answerKey } from '../../vocab/text';
import { Confirm, Screen, num, plural } from '../kit';
import { back } from '../router';

export function Stats() {
  const profile = useStore((s) => s.profile);
  const lists = useStore((s) => s.lists);
  const [confirm, setConfirm] = useState(false);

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
  const km = profile.totalDistance / 1000;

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

      <h2 class="section-title">Spiele</h2>
      <div class="group">
        <div class="row">
          <span class="row-main row-title">Runden gespielt</span>
          <span class="row-value tabular">{num(profile.gamesPlayed)}</span>
        </div>
        <div class="row">
          <span class="row-main row-title">Beste Serie</span>
          <span class="row-value tabular">{plural(profile.bestStreak, 'Antwort', 'Antworten')}</span>
        </div>
        <div class="row">
          <span class="row-main row-title">Gesamtstrecke</span>
          <span class="row-value tabular">{km >= 1 ? `${km.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` : `${num(profile.totalDistance)} m`}</span>
        </div>
        <div class="row">
          <span class="row-main row-title">Münzen gesammelt</span>
          <span class="row-value tabular">{num(profile.coinsCollected)}</span>
        </div>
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
      <p class="section-note center">Münzen und Vokabellisten bleiben erhalten.</p>
      <Confirm
        open={confirm}
        title="Statistik zurücksetzen?"
        text="Rekord, Zähler, Fehlerliste und der Lernstand aller Vokabeln werden gelöscht. Münzen und Listen bleiben."
        confirm="Zurücksetzen"
        danger
        onConfirm={resetStats}
        onClose={() => setConfirm(false)}
      />
    </Screen>
  );
}
