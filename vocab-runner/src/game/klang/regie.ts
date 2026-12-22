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
    case 'power-end':
      if (!e.used) sfx.powerEnd(e.kind);
      break;
    case 'shield-hit':
      sfx.shield();
      break;
    case 'question':
      sfx.question();
      break;
    case 'answer': {
      sfx.gate();
      if (!e.gate.correct) sfx.wrong();
      else {
        sfx.correct(s.streak);
        const m = streakMoment(s.streak);
        if (m) sfx.big(m.stage);
      }
      break;
    }
    case 'combo':
      // große Serien haben ihren eigenen Klang
      if (!streakMoment(e.bonus.streak)) sfx.combo(e.bonus.level as 1 | 2 | 3);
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
export function soundState(s: GameSim, tunnel: boolean, night: number, dt: number): SoundState {
  const v = s.speed / Math.max(1, s.pace);
  return {
    dt,
    speed: clamp((v - TEMPO.normal.v0) / (TEMPO.normal.vmax - TEMPO.normal.v0), 0, 1),
    tunnel,
    slow: s.momentK,
    rush: clamp((s.pace - 1) / (BOOST.pace - 1), 0, 1),
    streak: s.streak,
    distance: s.P,
    asking: s.plan.gates.some((g) => g.state === 'asked'),
    down: s.state === 'crashed' || s.state === 'over',
    night,
  };
}
