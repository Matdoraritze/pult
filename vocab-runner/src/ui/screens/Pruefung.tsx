// Prüfungsmodus: einrichten, schreiben, Ergebnis.
import '../lernseiten.css';
import { topicLabel } from '../../lernen/runde';
import { useNames } from '../../pruefung/versuch';
import { Einrichten } from '../pruefung/Einrichten';
import { Ergebnis } from '../pruefung/Ergebnis';
import { Schreiben } from '../pruefung/Schreiben';

useNames(topicLabel);

export default function Pruefung({ step, id }: { step?: 'run' | 'result'; id?: string }) {
  if (step === 'run') return <Schreiben />;
  if (step === 'result' && id) return <Ergebnis id={id} />;
  return <Einrichten />;
}
