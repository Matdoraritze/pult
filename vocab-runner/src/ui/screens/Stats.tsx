// Fortschritt: erst das Lernen (Level, Entwicklung, Übungsbedarf, Fehler, Fächer, Prüfungen), dann das Spiel (Bestenliste, Serie, Zahlen).
import { useMemo, useRef, useState } from 'preact/hooks';
import { characterById } from '../../game/characters';
import { softHyphens } from '../../game/view/silben';
import { SUBJECTS } from '../../lernen/faecher';
import { parseMaterialTopic } from '../../lernen/material';
import { chooseTopic, contentOf, topicName, topicPractice } from '../../lernen/runde';
import { GOALS, lastWeek, latestRate, learnDays, levelInfo, nextGoal, recentRate, spans, weakTopics, type Span, type TopicStats } from '../../lernen/stand';
import { subject } from '../../lernen/faecher';
import type { SubjectId } from '../../lernen/typen';
import { setPractice } from '../../modi/plan';
import { TIME_CHOICES, mode as modeDef } from '../../modi/modi';
import { ACHIEVEMENTS } from '../../vocab/achievements';
import { isMastered } from '../../vocab/srs';
import { resetOwnStats } from '../../karten/karten';
import { getState, resetStats, useStore } from '../../vocab/store';
import { clearMistakes, mistakes } from '../../lernen/fehler';
import { clearTalks } from '../../pruefung/muendlich';
import { clearExams } from '../../pruefung/versuch';
import { StreakGates } from '../parts/Serie';
import { IconChevron, IconTown, IconTrophy } from '../icons';
import { Confirm, Screen, Segmented, num, plural } from '../kit';
import { noQuestions } from '../parts/Nachladen';
import { Avatar } from '../parts/Avatar';
import { GoalMark } from '../parts/Lernziel';
import { WeekCard } from '../parts/Rueckblick';
import { LevelRing } from '../parts/Level';
import { isRunnerTest } from '../../vocab/types';
import { go } from '../router';
import { SubjectTile } from '../symbole';

/** So viele Läufe und Prüfungen sind zugeklappt zu sehen. */
const TOP = 5;

const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` : `${num(m)} m`);
const day = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
const percent = (x: number) => `${Math.round(x * 100)} %`;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div class="row">
      <span class="row-main row-title">{label}</span>
      <span class="row-value tabular">{value}</span>
    </div>
  );
}

/** Genau dieses Thema üben; bei eigenem Material nur die Fragen aus dem Abschnitt. */
export const practise = async (id: string) => {
  if (!chooseTopic(id)) return;
  if (parseMaterialTopic(id)?.section) {
    const content = contentOf(getState().profile.choice);
    const list = await topicPractice(content, [id]).catch(noQuestions);
    if (!list) return;
    if (list.length) {
      setPractice(content, list, topicName(id)!.name);
      return go({ name: 'play', what: { kind: 'practice' } });
    }
  }
  go({ name: 'play' });
};

type Unit = 'day' | 'week' | 'run';
const UNITS: { value: Unit; label: string }[] = [
  { value: 'day', label: '14 Tage' },
  { value: 'week', label: '12 Wochen' },
  { value: 'run', label: 'Runden' },
];

/** Runde Obergrenze für die Achse: 10, 20, 50, 100 … */
function niceMax(n: number): number {
  for (let step = 10; ; step *= 10) for (const f of [1, 2, 3, 4, 5, 6, 8]) if (step * f >= n) return step * f;
}

/** So viele Runden zeigt die Entwicklung */
const LAST_RUNS = 12;

/** Richtige Antworten je Tag oder Woche als Säulen, bei Runden der Anteil richtiger Antworten. Antippen, Zeigen oder Pfeiltasten zeigen die genauen Zahlen. */
function Development() {
  const days = useStore((s) => s.profile.days);
  const [unit, setUnit] = useState<Unit>('day');
  const [pick, setPick] = useState<number | null>(null);
  const now = Date.now();
  const runs = useStore((s) => s.profile.runs);
  const byRun = unit === 'run';
  const list: Span[] = useMemo(() => (unit === 'run' ? runs.slice(-LAST_RUNS).map((r) => ({ from: r.at, to: r.at, correct: r.correct, wrong: r.wrong, xp: 0 })) : spans(days, now, unit, unit === 'day' ? 14 : 12)), [days, runs, unit]);
  const count = list.length;
  const share = (s: Span) => s.correct / Math.max(1, s.correct + s.wrong);
  const value = (s: Span) => (byRun ? share(s) * 100 : s.correct);
  const top = byRun ? 100 : niceMax(Math.max(...list.map((s) => s.correct)));
  // Runden: die neuere Hälfte gegen die ältere
  const [older, newer] = useMemo(() => {
    const half = Math.floor(count / 2);
    const rate = (a: Span[]) => a.reduce((n, s) => n + s.correct, 0) / Math.max(1, a.reduce((n, s) => n + s.correct + s.wrong, 0));
    return [rate(list.slice(0, half)), rate(list.slice(count - half))];
  }, [list]);
  // die letzten sieben Tage gegen die sieben davor (Kalenderwochen verglichen eine halbe Woche mit einer ganzen)
  const [before, recent] = useMemo(() => {
    const d = spans(days, now, 'day', 14).map((x) => x.correct);
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    return [sum(d.slice(0, 7)), sum(d.slice(7))];
  }, [days]);
  const diff = recent - before;
  const touch = useRef(false);
  const at = pick === null ? null : list[pick];
  const short = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
  const note = (i: number) => runs[runs.length - count + i];
  const long = (s: (typeof list)[number]) => (byRun ? `${short(s.from)} · ${subject(note(list.indexOf(s)).subject).name} · ${modeDef(note(list.indexOf(s)).mode).name}` : unit === 'day' ? new Date(s.from).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) : `${short(s.from)} – ${short(s.to)}`);
  const said = (s: (typeof list)[number]) => (s.correct + s.wrong ? `${num(s.correct)} von ${num(s.correct + s.wrong)} richtig` : 'nicht gespielt');

  return (
    <section class="dev">
      <div class="dev-head">
        {at ? (
          <div aria-live="polite">
            <div class="k">{long(at)}</div>
            <div class="dev-big">
              {byRun ? percent(share(at)) : num(at.correct)}
              <small>{byRun ? ` · ${num(at.correct)} von ${num(at.correct + at.wrong)} richtig` : at.correct + at.wrong ? ` von ${num(at.correct + at.wrong)} richtig · ${num(at.xp)} EP` : ' · nicht gespielt'}</small>
            </div>
          </div>
        ) : byRun ? (
          <div>
            <div class="k">{count ? `Richtig in den letzten ${count} Runden` : 'Runden'}</div>
            <div class="dev-big">
              {count ? percent(list.reduce((n, s) => n + s.correct, 0) / list.reduce((n, s) => n + s.correct + s.wrong, 0)) : '–'}
              <small>{count >= 4 ? (Math.abs(newer - older) < 0.02 ? ' · gleichbleibend' : newer > older ? ` · zuletzt besser: ${percent(older)} → ${percent(newer)}` : ` · zuletzt ${percent(newer)}, davor ${percent(older)}`) : ' · ab vier Runden siehst du hier, wohin es geht'}</small>
            </div>
          </div>
        ) : (
          <div>
            <div class="k">Richtig in den letzten 7 Tagen</div>
            <div class="dev-big">
              {num(recent)}
              <small>
                {recent || before ? (diff === 0 ? ' · so viele wie in den 7 Tagen davor' : ` · ${num(Math.abs(diff))} ${diff > 0 ? 'mehr' : 'weniger'} als davor`) : ' · Los geht’s mit der ersten Runde'}
              </small>
            </div>
          </div>
        )}
      </div>
      <div class="dev-plot" onPointerLeave={(e) => e.pointerType === 'mouse' && setPick(null)}>
        <div class="dev-grid" aria-hidden="true">
          {[top, top / 2, 0].map((v) => (
            <span key={v}>
              <i>{byRun ? percent(v / 100) : num(v)}</i>
            </span>
          ))}
        </div>
        <div class="dev-bars" role="group" aria-label={byRun ? 'Anteil richtiger Antworten je Runde' : unit === 'day' ? 'Richtige Antworten je Tag' : 'Richtige Antworten je Woche'}>
          {list.map((s, i) => (
            <button
              key={`${unit}${s.from}-${i}`}
              class={`dev-bar${pick === i ? ' on' : ''}${pick !== null && pick !== i ? ' off' : ''}`}
              aria-label={`${long(s)}: ${said(s)}`}
              aria-pressed={pick === i ? 'true' : 'false'}
              onPointerDown={(e) => (touch.current = e.pointerType !== 'mouse')}
              onClick={() => setPick(touch.current && pick === i ? null : i)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setPick(i)}
              onFocus={(e) => (e.currentTarget as HTMLElement).matches(':focus-visible') && setPick(i)}
            >
              <span class="dev-slot">
                <i style={`height:${(value(s) / top) * 100}%;--i:${i}`} />
              </span>
              <span class="dev-label" aria-hidden="true">
                {byRun
                  ? i === count - 1
                    ? 'Zuletzt'
                    : ''
                  : unit === 'day'
                  ? i === count - 1
                    ? 'Heute'
                    : (count - 1 - i) % 3 === 0
                      ? short(s.from)
                      : ''
                  : (count - 1 - i) % 3 === 0
                    ? short(s.from)
                    : ''}
              </span>
            </button>
          ))}
        </div>
      </div>
      <Segmented
        label="Zeitraum"
        value={unit}
        options={UNITS}
        onChange={(u) => {
          setPick(null);
          setUnit(u);
        }}
      />
    </section>
  );
}

function Meter({ value }: { value: number }) {
  return (
    <span class="skill-bar" aria-hidden="true">
      <i style={`width:${Math.max(3, value * 100)}%`} />
    </span>
  );
}

interface Known {
  id: string;
  name: string;
  sub: string;
  stats: TopicStats;
}

/** Alle geübten Themen, nach Fach sortiert; ein Fach klappt seine Themen auf. */
function SubjectList() {
  const topics = useStore((s) => s.profile.topics);
  const lists = useStore((s) => s.lists);
  const materials = useStore((s) => s.materials);
  const [open, setOpen] = useState<SubjectId | null>(null);
  const by = useMemo(() => {
    const m = new Map<SubjectId, Known[]>();
    for (const [id, stats] of Object.entries(topics)) {
      const t = topicName(id);
      if (t && stats.seen) m.set(t.subject, [...(m.get(t.subject) ?? []), { id, name: t.name, sub: t.sub, stats }]);
    }
    return m;
  }, [topics, lists, materials]);
  const seen = SUBJECTS.filter((s) => by.has(s.id));
  if (!seen.length) return <p class="section-note">Sobald du Fragen beantwortet hast, steht hier, wie sicher du in jedem Thema bist.</p>;
  return (
    <div class="group">
      {seen.map((s) => {
        const list = by.get(s.id)!.sort((a, b) => b.stats.last - a.stats.last);
        const n = list.reduce((x, t) => x + t.stats.seen, 0);
        const right = list.reduce((x, t) => x + t.stats.correct, 0);
        const skill = list.reduce((x, t) => x + t.stats.skill * t.stats.seen, 0) / n;
        const on = open === s.id;
        return (
          <div class="skill-group" key={s.id}>
            <button class="row skill-row" aria-expanded={on ? 'true' : 'false'} onClick={() => setOpen(on ? null : s.id)}>
              <SubjectTile id={s.id} size={34} />
              <span class="row-main">
                <span class="skill-line">
                  <span class="row-title">{s.name}</span>
                  <span class="row-value tabular">{percent(skill)}</span>
                </span>
                <Meter value={skill} />
                <span class="row-sub">{`${num(right)} richtig · ${num(n - right)} falsch · ${plural(list.length, 'Thema', 'Themen')}`}</span>
              </span>
              <IconChevron class={`chev skill-chevron${on ? ' open' : ''}`} />
            </button>
            {on && (
              <ul class="skill-topics">
                {list.map((t) => {
                  const next = nextGoal(t.stats);
                  // Ein erreichtes Ziel bleibt; hakt es inzwischen, sagt es die Zeile darunter
                  const rusty = (t.stats.goal ?? 0) >= 2 && latestRate(t.stats) < 0.75;
                  return (
                    <li key={t.id}>
                      <button class="topic-row" onClick={() => void practise(t.id)} aria-label={`${t.name} üben`}>
                        <GoalMark stage={t.stats.goal ?? 0} />
                        <span class="topic-main">
                          <span class="skill-line">
                            <span class="skill-name">
                              {t.name}
                              {s.id !== 'vokabeln' && t.sub !== s.name && <small>{t.sub}</small>}
                            </span>
                            <span class="tabular topic-count">{`${num(t.stats.correct)}/${num(t.stats.seen)}`}</span>
                          </span>
                          <small class="topic-goal">
                            {rusty ? 'Auffrischen lohnt sich' : next ? `${t.stats.goal ? `${GOALS[t.stats.goal - 1].name} · ` : ''}bis „${next.goal.name}“ ${next.left}` : 'Gemeistert'}
                          </small>
                        </span>
                        <IconChevron />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function WeakTopics() {
  const topics = useStore((s) => s.profile.topics);
  const lists = useStore((s) => s.lists);
  const materials = useStore((s) => s.materials);
  const weak = useMemo(() => weakTopics(topics, 20).flatMap((w) => (topicName(w.id) ? [{ ...w, t: topicName(w.id)! }] : [])).slice(0, 4), [topics, lists, materials]);
  const enough = Object.values(topics).some((t) => t.seen >= 4);
  if (!weak.length) return <p class="section-note">{enough ? 'Gerade nichts: In allen geübten Themen sind mindestens drei von vier Antworten richtig.' : 'Nach ein paar Runden siehst du hier, welche Themen noch Übung brauchen.'}</p>;
  return (
    <div class="group">
      {weak.map(({ id, t, stats }) => (
        <div class="row" key={id}>
          <SubjectTile id={t.subject} size={34} />
          <span class="row-main">
            <span class="row-title">{softHyphens(t.name, 'de', 12)}</span>
            <span class="row-sub">{`${t.sub} · zuletzt ${percent(recentRate(stats))} richtig`}</span>
          </span>
          <button class="btn btn-secondary btn-sm" onClick={() => void practise(id)} aria-label={`${t.name} üben`}>
            Üben
          </button>
        </div>
      ))}
    </div>
  );
}

function Exams() {
  const exams = useStore((s) => s.profile.exams);
  const [all, setAll] = useState(false);
  if (!exams.length) return null;
  return (
    <>
      <h2 class="section-title">Prüfungen und Tests</h2>
      <div class="group">
        {(all ? exams : exams.slice(0, 3)).map((e) => (
          <div class="row" key={e.at}>
            <span class={`grade-badge g${e.grade}`} aria-label={`Note ${e.grade}`}>
              {e.grade}
            </span>
            <span class="row-main">
              <span class="row-title">{e.title}</span>
              <span class="row-sub">{`${isRunnerTest(e) ? 'Test im Lauf' : 'Prüfung'} · ${day(e.at)} · ${e.correct} von ${e.total} richtig`}</span>
            </span>
          </div>
        ))}
        {exams.length > 3 && (
          <button class="row board-more" onClick={() => setAll(!all)}>
            {all ? 'Weniger anzeigen' : `Alle ${exams.length} anzeigen`}
          </button>
        )}
      </div>
    </>
  );
}

export function Stats() {
  const profile = useStore((s) => s.profile);
  const lists = useStore((s) => s.lists);
  const [confirm, setConfirm] = useState(false);
  const [all, setAll] = useState(false);

  const words = useMemo(() => {
    let asked = 0, mastered = 0;
    for (const l of lists)
      for (const e of l.entries) {
        if (e.stats && e.stats.seen > 0) asked++;
        if (isMastered(e)) mastered++;
      }
    return { asked, mastered };
  }, [lists]);

  const book = mistakes.use((b) => b.items);
  const often = useMemo(() => [...book].filter((m) => !m.done).sort((a, b) => b.count - a.count || b.last - a.last).slice(0, 8), [book]);

  const answered = profile.correct + profile.wrong;
  const best = all ? profile.highscores : profile.highscores.slice(0, TOP);
  const level = levelInfo(profile.xp);
  const learned = learnDays(profile.days);
  const week = lastWeek(profile.days, Date.now()).filter(Boolean).length;
  const goals = Object.values(profile.topics);
  const safe = goals.filter((t) => (t.goal ?? 0) >= 2).length;
  const trophies = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;

  return (
    <Screen title="Fortschritt">
      <div class="level-card">
        <LevelRing xp={profile.xp} size={76} />
        <div class="level-text">
          <h2>{level.title}</h2>
          <p>
            Noch <b class="tabular">{num(level.span - level.into)}</b> Erfahrungspunkte bis Level {level.level + 1}
          </p>
        </div>
      </div>
      <div class="stat-hero three">
        <div class="stat-card">
          <div class="k">Richtig</div>
          <div class="v">{answered ? percent(profile.correct / answered) : '–'}</div>
          <div class="k-sub">{`von ${num(answered)}`}</div>
        </div>
        <div class="stat-card">
          <div class="k">Lerntage</div>
          <div class="v">{num(learned)}</div>
          <div class="k-sub">{`${week} in 7 Tagen`}</div>
        </div>
        <button class="stat-card" onClick={() => go({ name: 'trophies' })} aria-label={`${trophies} von ${ACHIEVEMENTS.length} Trophäen. Ansehen`}>
          <div class="k">Trophäen</div>
          <div class="v icon-v gold">
            <IconTrophy />
            {trophies}
          </div>
          <div class="k-sub">{`von ${ACHIEVEMENTS.length}`}</div>
        </button>
      </div>

      <h2 class="section-title">Entwicklung</h2>
      <Development />
      <WeekCard />

      <h2 class="section-title">Das lohnt sich zu üben</h2>
      <WeakTopics />

      <h2 class="section-title">Häufige Fehler</h2>
      {often.length ? (
        <div class="group">
          {often.map((m) => (
            <div class="row" key={m.key}>
              <span class="row-main">
                <span class="row-title">{m.prompt}</span>
                <span class="row-sub">{m.answer}</span>
              </span>
              <span class="row-value tabular">{m.count}×</span>
            </div>
          ))}
          <button class="row board-more" onClick={() => go({ name: 'mistakes' })}>
            Zur Fehlerliste
          </button>
        </div>
      ) : (
        <p class="section-note">Gerade keine offenen Fehler.</p>
      )}

      <h2 class="section-title">Fächer und Lernziele</h2>
      <SubjectList />
      {goals.length > 0 && (
        <div class="group section-gap">
          <button class="row" onClick={() => go({ name: 'town' })}>
            <span class="tile" style="--tile:#c9760f">
              <IconTown />
            </span>
            <span class="row-main">
              <span class="row-title">Wissensstadt</span>
              <span class="row-sub">Deine Themen als Häuser: je sicherer, desto höher</span>
            </span>
            <IconChevron />
          </button>
        </div>
      )}
      {goals.length > 0 && (
        <p class="section-note">
          {safe ? `${plural(safe, 'Thema', 'Themen')} mindestens „Sicher“. ` : ''}
          {GOALS.map((g) => `„${g.name}“: ${g.how}.`).join(' ')} Erreichte Ziele bleiben.
        </p>
      )}

      <Exams />

      <h2 class="section-title">Bestenliste</h2>
      {best.length ? (
        <div class="group">
          <ol class="board">
            {best.map((h, i) => (
              <li class="row" key={i}>
                <span class={`board-rank${i < 3 ? ` r${i + 1}` : ''}`}>{i + 1}</span>
                <Avatar of={characterById(h.character)} size={38} />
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

      <h2 class="section-title">Beste Serie</h2>
      <div class="best-line">
        <span>
          <b>{num(profile.bestStreak)}</b> {profile.bestStreak === 1 ? 'Antwort' : 'Antworten'} in Folge
          <small>Aus Runner und Quiz. Dein Rekord verfällt nicht.</small>
        </span>
        <StreakGates best={profile.bestStreak} />
      </div>

      <h2 class="section-title">Der Runner in Zahlen</h2>
      <div class="group">
        <Row label="Runden gespielt" value={num(profile.gamesPlayed)} />
        <Row label="Weitester Lauf" value={distance(profile.bestDistance)} />
        <Row label="Gesamtstrecke" value={distance(profile.totalDistance)} />
        {words.asked > 0 && <Row label="Vokabeln sicher gelernt" value={`${num(words.mastered)} von ${num(words.asked)}`} />}
        {profile.bossWins > 0 && <Row label="Wächter besiegt" value={num(profile.bossWins)} />}
        {profile.chests > 0 && <Row label="Truhen geöffnet" value={num(profile.chests)} />}
        {profile.duels > 0 && <Row label="Duelle gespielt" value={num(profile.duels)} />}
        {TIME_CHOICES.map((t) => profile.bests[`zeit.${t}`] > 0 && <Row key={t} label={`Zeitrennen, ${t} Sekunden`} value={plural(profile.bests[`zeit.${t}`], 'Treffer', 'Treffer')} />)}
        <Row label="Serien-Meilensteine" value={num(profile.combos)} />
        <Row label="Power-ups eingesammelt" value={num(profile.powerups)} />
        <Row label="Vom Schild gerettet" value={`${num(profile.shieldSaves)}×`} />
        <Row label="Münzen gesammelt" value={num(profile.coinsCollected)} />
      </div>

      <button class="btn btn-danger btn-block section-gap" onClick={() => setConfirm(true)} disabled={!profile.gamesPlayed && !answered && !book.length}>
        Statistik zurücksetzen
      </button>
      <p class="section-note center">Level, Münzen, Figuren, Welten, Schätze, Trophäen und deine Inhalte bleiben erhalten.</p>
      <Confirm
        open={confirm}
        title="Statistik zurücksetzen?"
        text="Rekorde, Bestenliste, Zähler, alle Prüfungen (auch mündliche und noch offene), die Fehlerliste und der Lernstand aller Themen und Vokabeln werden gelöscht. Level, Münzen, Figuren, Welten, Schätze, Trophäen und deine Inhalte bleiben."
        confirm="Zurücksetzen"
        danger
        onConfirm={() => {
          resetStats();
          resetOwnStats();
          clearExams();
          clearTalks();
          clearMistakes();
        }}
        onClose={() => setConfirm(false)}
      />
    </Screen>
  );
}
