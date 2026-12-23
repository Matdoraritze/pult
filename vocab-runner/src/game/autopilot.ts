// Automatischer Läufer für Tests: folgt dem garantiert freien Weg, springt und rutscht rechtzeitig
// und wählt an Toren eine Spur nach Vorgabe. (Im Spiel selbst wird das nicht benutzt.)
import { LANE_X, PLAYER } from './config';
import type { Question } from './quiz';
import type { GameSim } from './sim';
import { nearEdge } from './track';

export type GateChoice = (q: Question) => number;

/** @param patience  so viele Sekunden bleibt er in der Überlegungsphase stehen (Infinity = wartet bis zum Ende) */
export function autopilotStep(sim: GameSim, gateChoice: GateChoice, patience = 0.6) {
  const r = sim.runner;
  if (sim.hold) {
    const want = gateChoice(sim.hold.gate.question!);
    if (Math.abs(r.x - LANE_X[r.lane]) > 0.2) return;
    if (r.lane !== want) sim.input(want > r.lane ? 'right' : 'left');
    else if (sim.think - sim.hold.left >= patience) sim.go();
    return;
  }
  const P = sim.P;
  const v = Math.max(sim.speed, 1);
  const laneFree = (lane: number, a: number, b: number) =>
    !sim.spawner.obstacles.some((o) => {
      if (o.lane !== lane) return false;
      const e = nearEdge(o, P);
      return e < b && e + o.len > a;
    });
  // Ziel: nächstes Tor (falls nah), sonst nächster Wegpunkt
  let target = -1;
  const gate = sim.plan.gates.find((g) => g.s > P && g.question && g.state !== 'passed');
  if (gate && gate.s - P < v * 2.2) target = gateChoice(gate.question!);
  else {
    const next = sim.spawner.path.find((p) => p.s > P + PLAYER.halfD);
    if (next) target = next.lane;
  }
  if (target >= 0 && target !== r.lane && Math.abs(r.x - LANE_X[r.lane]) < 0.4) {
    const dir = target > r.lane ? 1 : -1;
    if (laneFree(r.lane + dir, P - 1.2, P + v * 0.3 + 1.5)) sim.input(dir > 0 ? 'right' : 'left');
  }
  // Hindernisse in der eigenen Spur
  for (const o of sim.spawner.obstacles) {
    if (o.lane !== r.nearestLane) continue;
    const dist = nearEdge(o, P) - (P + PLAYER.halfD);
    if (dist < -o.len || dist > v * 0.6) continue;
    if (o.kind === 'barrier' && !r.airborne && dist <= v * 0.2 + 0.2) sim.input('jump');
    if (o.kind === 'overhead' && !r.sliding && dist <= v * 0.12 + 0.3) sim.input('slide');
  }
}
