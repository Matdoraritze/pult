// Klangregie: übersetzt, was im Spiel passiert, in Klänge. Reine Zuordnung – so lässt sich ein ganzer Lauf auch ohne
// Bild durchspielen und messen (grafik/klang.mjs, tests/unit/klang.test.ts).
import type { Sfx, SoundState } from '../audio';
import { BOOST, LANE_X, TEMPO, streakMoment } from '../config';
import type { GameSim, SimEvent } from '../sim';
import { clamp } from '../util';

export function cue(sfx: Sfx, e: SimEvent, s: GameSim) {
  switch (e.type) {
    case 'coin':
      sfx.coin(e.magnet);
      break;
    case 'power':
      sfx.power(e.kind);
      break;
    case 'power-low':
      sfx.powerLow(e.left);
      break;
    case 'focus':
      sfx.focus();
      break;
    case 'comeback':
      sfx.comeback();
      break;
    case 'gold-rain':
      sfx.goldRain();
      break;
    case 'power-end':
      if (!e.used) sfx.powerEnd(e.kind);
      break;
    case 'shield-hit':
      sfx.shield();
      break;
    case 'smash':
      sfx.smash(e.n);
      break;
    case 'near':
      if (e.slow) sfx.near(-e.dir);
      break;
    case 'question':
      sfx.question();
      break;
    case 'hold':
      sfx.hold();
      break;
    case 'tick':
      sfx.count(e.left);
      break;
    case 'go':
      sfx.go(e.tapped);
      break;
    case 'key':
      sfx.key();
      break;
    case 'chest-open':
    case 'chest-locked':
      sfx.chest(e.type === 'chest-open');
      break;
    case 'boss-hit':
      sfx.strike(e.crit);
      break;
    case 'boss-strike':
      sfx.hurt();
      break;
    case 'finish':
      if (e.won && !s.rules.secret) sfx.victory(s.bossMax > 0);
      break;
    case 'answer': {
      sfx.gate();
      // Prüfung: Ob die Antwort stimmt, verrät erst die Auswertung
      if (s.rules.secret) sfx.question();
      else if (!e.gate.correct) sfx.wrong();
      else {
        sfx.correct(s.streak);
        const m = streakMoment(s.streak);
        if (m) sfx.big(m.stage);
      }
      break;
    }
    case 'combo':
      // große Serien haben ihren eigenen Klang
      if (!streakMoment(e.bonus.streak)) sfx.combo(e.bonus.level);
      break;
    case 'bump':
      sfx.bump();
      break;
    case 'crash':
      sfx.crash();
      break;
    case 'over':
      sfx.finish();
      break;
    case 'runner': {
      const r = s.runner;
      if (e.e === 'jump') sfx.jump(s.power.boost > 0 ? 1 : 0);
      else if (e.e === 'land') sfx.land(r.fastFall ? 1 : 0.4);
      else if (e.e === 'slide') sfx.slide();
      else if (e.e === 'lane') sfx.lane(Math.sign(LANE_X[r.lane] - r.x));
      break;
    }
  }
}

/** Zustand der Klangwelt aus dem Spielstand. */
export function soundState(s: GameSim, tunnel: boolean, night: number, dt: number, water = 0, rain = 0): SoundState {
  const v = s.speed / Math.max(1, s.pace);
  return {
    dt,
    speed: clamp((v - TEMPO.normal.v0) / (TEMPO.normal.vmax - TEMPO.normal.v0), 0, 1),
    tunnel,
    slow: s.momentK,
    rush: clamp((s.pace - 1) / (BOOST.pace - 1), 0, 1),
    streak: s.streak,
    distance: s.P,
    asking: !!s.hold || s.plan.gates.some((g) => g.state === 'asked'),
    down: s.state === 'crashed' || s.state === 'over',
    night,
    water,
    rain,
  };
}
