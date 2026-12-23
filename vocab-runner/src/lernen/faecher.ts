// Verzeichnis der Fächer und ihrer Themen. Ohne die Aufgaben selbst: Die kommen erst, wenn ein Fach gespielt wird.
import type { Subject, SubjectId, TaskSource, Topic } from './typen';

export const SUBJECTS: readonly Subject[] = [
  { id: 'vokabeln', name: 'Vokabeln', runner: 'Vokabel-Runner', tagline: 'Deine Listen, zwölf Sprachen', color: '#0a7aff', topics: [] },
  { id: 'geschichte', name: 'Geschichte', runner: 'Geschichts-Runner', tagline: 'Fragen aus deinen eigenen Buchseiten', color: '#b3541e', topics: [] },
  {
    id: 'mathe',
    name: 'Mathematik',
    runner: 'Mathe-Runner',
    tagline: 'Immer neue Aufgaben in drei Stufen',
    color: '#5e5ce6',
    topics: [
      { id: 'mathe.grund', name: 'Grundrechenarten', hint: 'Plus, minus, mal und geteilt' },
      { id: 'mathe.brueche', name: 'Brüche', hint: 'Kürzen, erweitern und rechnen' },
      { id: 'mathe.prozent', name: 'Prozentrechnung', hint: 'Prozentwert, Prozentsatz und Grundwert' },
      { id: 'mathe.gleichungen', name: 'Gleichungen', hint: 'Nach x auflösen' },
      { id: 'mathe.geometrie', name: 'Geometrie', hint: 'Flächen, Umfang, Winkel und Körper' },
    ],
  },
  {
    id: 'chemie',
    name: 'Chemie',
    runner: 'Chemie-Runner',
    tagline: 'Elemente, Formeln und Reaktionen',
    color: '#00a5a0',
    topics: [
      { id: 'chemie.symbole', name: 'Elemente und Symbole', hint: 'Von Ag bis Zn' },
      { id: 'chemie.periodensystem', name: 'Periodensystem', hint: 'Gruppen, Perioden und Ordnungszahlen' },
      { id: 'chemie.formeln', name: 'Chemische Formeln', hint: 'Wasser, Salze, Säuren und Gase' },
      { id: 'chemie.begriffe', name: 'Fachbegriffe', hint: 'Definitionen kurz und genau' },
      { id: 'chemie.grundlagen', name: 'Grundlagen', hint: 'Stoffe, Atombau und Reaktionen' },
    ],
  },
  {
    id: 'bio',
    name: 'Biologie',
    runner: 'Biologie-Runner',
    tagline: 'Vom Zellkern bis zum Ökosystem',
    color: '#2f9e44',
    topics: [
      { id: 'bio.zelle', name: 'Zellen', hint: 'Aufbau und Bestandteile' },
      { id: 'bio.organe', name: 'Organe', hint: 'Aufgaben im Körper' },
      { id: 'bio.koerper', name: 'Körper und Prozesse', hint: 'Atmung, Verdauung, Blut und Sinne' },
      { id: 'bio.pflanzen', name: 'Pflanzen und Ökologie', hint: 'Fotosynthese, Blüte und Nahrungsketten' },
      { id: 'bio.genetik', name: 'Genetik und Evolution', hint: 'Vererbung, DNA und Anpassung' },
      { id: 'bio.tiere', name: 'Tiere', hint: 'Klassen, Merkmale und Lebensweise' },
    ],
  },
  {
    id: 'geo',
    name: 'Geografie',
    runner: 'Geografie-Runner',
    tagline: 'Einmal um die Welt',
    color: '#e07a00',
    topics: [
      { id: 'geo.hauptstaedte', name: 'Länder und Hauptstädte', hint: 'Europa und die Welt' },
      { id: 'geo.fluesse', name: 'Flüsse und Gebirge', hint: 'Ströme, Gipfel, Seen und Meere' },
      { id: 'geo.kontinente', name: 'Kontinente und Regionen', hint: 'Wo liegt was?' },
      { id: 'geo.deutschland', name: 'Deutschland', hint: 'Bundesländer, Städte und Landschaften' },
      { id: 'geo.karte', name: 'Kartenwissen', hint: 'Maßstab, Gradnetz und Himmelsrichtungen' },
      { id: 'geo.zusammenhaenge', name: 'Zusammenhänge', hint: 'Klima, Vulkane, Wetter und Wirtschaft' },
    ],
  },
];

export const subject = (id: SubjectId): Subject => SUBJECTS.find((s) => s.id === id) ?? SUBJECTS[0];

export function topicById(id: string): Topic | null {
  for (const s of SUBJECTS) for (const t of s.topics) if (t.id === id) return t;
  return null;
}

/** Aufgaben eines Fachs laden (eigene Datei je Fach). */
export async function loadTasks(id: SubjectId): Promise<readonly TaskSource[]> {
  switch (id) {
    case 'mathe':
      return (await import('./mathe')).MATHE;
    case 'chemie':
      return (await import('./daten/chemie')).CHEMIE;
    case 'bio':
      return (await import('./daten/bio')).BIO;
    case 'geo':
      return (await import('./daten/geo')).GEO;
    default:
      return [];
  }
}
