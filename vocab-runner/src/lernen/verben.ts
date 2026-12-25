// Deutsche Verben, wie sie in Schulbüchern vorkommen, und ihre gebeugten Formen. Daran erkennt die Fragenerstellung das
// Verb eines Satzes – und daran hängt, ob eine Frage sprachlich stimmt. Regelmäßige Formen werden gebildet, unregelmäßige
// stehen hier.

/** regelmäßige Verben (Grundform) */
const WEAK =
  'abhängen achten ändern ängstigen anerkennen antworten arbeiten atmen äußern bauen beachten beantragen beantworten bearbeiten beatmen beauftragen bedecken bedeuten bedienen bedrohen beeinflussen beenden befestigen befeuchten befinden befördern befragen befreien befriedigen ' +
  'befruchten begegnen begeistern begleiten begrenzen begründen begrüßen behandeln behaupten beherrschen behindern beklagen bekämpfen belasten beleuchten belohnen bemerken benachteiligen benennen benötigen benutzen beobachten berechnen berechtigen bereichern bereiten berichten berücksichtigen berühren beschäftigen beschleunigen beschränken beschützen beseitigen ' +
  'besetzen besichtigen besiedeln besiegen bestätigen bestimmen bestrafen besuchen beteiligen betonen betrachten bevölkern bevorzugen bewachen bewahren bewässern bewegen beweisen bewerten bewirken bewirtschaften bewohnen bezahlen bezeichnen bezwecken bilden bitten blicken blockieren blühen bohren brauchen bremsen brüten ' +
  'danken dauern decken definieren dehnen demonstrieren deuten dichten dienen diskutieren dominieren drehen drohen drucken drücken dulden düngen durchqueren ebnen ehren eignen eilen einigen empören enden entdecken entfachen entfalten entfernen entführen entlasten entmachten entscheiden entschuldigen entsorgen entstammen enttäuschen entwässern entwickeln entzünden erbauen erben ' +
  'erbeuten erblühen ereignen erfassen erfolgen erforschen erfordern ergänzen erhitzen erhöhen erholen erinnern erkranken erkunden erläutern erlauben erleben erledigen erleichtern ermöglichen ermorden ermutigen ernähren ernennen erneuern erobern eröffnen erreichen errichten erschaffen erschüttern ersetzen erstrecken ertönen erwarten erwärmen erweitern erwirtschaften erzählen erzeugen erzielen existieren ' +
  'färben fassen fehlen feiern festigen filmen filtern flüchten folgen folgern fordern fördern formen formulieren forschen fragen freuen fühlen führen füllen funktionieren fürchten füttern garantieren gefährden gehorchen gehören gelangen genehmigen genügen gestalten gewähren gewährleisten gewöhnen gießen gleiten gliedern glauben grenzen gründen grüßen ' +
  'haften handeln härten häufen heilen heiraten heizen hemmen herrschen hindern hinterlassen hoffen holen hören hungern importieren exportieren infizieren informieren interessieren investieren irren jagen kämpfen kaufen kehren kennzeichnen klagen klären kleben klettern klingen knüpfen kochen kombinieren konzentrieren kontrollieren kopieren kosten kreisen kreuzen krönen kritisieren kühlen kultivieren kümmern kündigen kürzen ' +
  'lagern lähmen landen lassen lauten leben leeren legen lehnen lehren leisten leiten lenken lernen leuchten liefern lindern locken lockern löschen lösen machen malen markieren marschieren mehren meinen meistern melden merken messen mindern mischen missachten modernisieren motivieren münden mustern nähern nähren neigen neutralisieren normalisieren nummerieren nutzen nützen ' +
  'öffnen opfern ordnen organisieren oxidieren pachten parken passen passieren pflanzen pflegen pflücken planen platzen plündern prägen predigen produzieren profitieren protestieren prüfen pumpen quellen rauben reagieren realisieren rechnen regnen reduzieren reformieren regeln regen regieren regulieren reichen reifen reinigen reisen reizen reparieren resultieren retten revoltieren richten roden rollen rösten rüsten sammeln säen sättigen säubern ' +
  'schaden schädigen schaffen schalten schätzen schenken schicken schildern schimmeln schlucken schmecken schmücken schnappen schonen schulden schützen schwächen schwanken schwärmen schwenken schwitzen segeln senken setzen sichern siedeln siegen signalisieren sinken sorgen spalten sparen speichern sperren spezialisieren spiegeln spielen spotten spüren stabilisieren stammen stapeln stärken starten stationieren steigern stellen steuern stimmen stoppen stören ' +
  'strahlen streben streiken streuen strömen strukturieren stürmen stürzen stützen suchen symbolisieren synthetisieren tagen tanken tarnen tasten tauchen tauen tauschen teilen testen tilgen töten trainieren transportieren trauen träumen trennen trocknen tropfen üben überdauern überdecken überfluten überführen überholen überleben überlisten übermitteln übernachten überprüfen überqueren überraschen überreden überreichen überschätzen überschwemmen übersetzen übertönen überwachen überwältigen überzeugen umfassen umgeben umgrenzen umhüllen umklammern umkreisen umrunden umschließen umsiedeln unterdrücken unterrichten unterstützen untersuchen unterteilen unterwerfen ' +
  'urteilen variieren verändern veranlassen veranstalten verarbeiten verbessern verbrauchen verbreiten verbrennen verbünden verdampfen verdauen verdeutlichen verdichten verdienen verdoppeln verdrängen verdünnen verdunsten verehren vereinbaren vereinen vereinfachen vereinigen verengen vererben verfassen verfaulen verfestigen verflüssigen verfolgen verfügen vergiften vergrößern verhaften verhandeln verhindern verjagen verkaufen verkleinern verknüpfen verkörpern verkünden verkürzen verlagern verlängern verlangen verlangsamen vermarkten vermehren vermeiden vermindern vermitteln vermuten vernachlässigen vernetzen vernichten veröffentlichen verordnen verpachten verpflichten verringern versalzen versammeln versanden verschärfen verschicken verschlechtern verschlüsseln verschmelzen verschmutzen verschulden versenken versetzen versichern versiegen versorgen verspotten verstärken verstecken verstopfen verstoßen versuchen verteidigen verteilen vertiefen vertrauen verursachen verurteilen vervielfachen vervollständigen verwalten verwandeln verwehren verwenden verwirklichen verwittern verwüsten verzehren verzichten verzögern verzweigen vollenden vollstrecken wachen wagen wählen wahrnehmen wandeln wandern wärmen warnen warten wechseln wecken wehen wehren weigern weinen welken wenden werten widmen wiederholen wimmeln wirken wirtschaften wohnen wollen wünschen zahlen zählen zeichnen zeigen zelten zerkleinern zersetzen zersplittern zerstören zerteilen zerstreuen zielen zögern züchten zünden zweifeln zwingen zerlegen zerreißen kondensieren sublimieren filtrieren dissoziieren kristallisieren rosten ätzen perlen schäumen eindicken gären erodieren abtragen ablagern schmelzen erstarren diffundieren wuchern nisten säugen schlüpfen häuten paaren balzen winden ranken keimen sprießen bestäuben hydrieren elektrolysieren kolonialisieren kolonisieren missionieren industrialisieren demokratisieren abdanken kapitulieren putschen boykottieren enteignen verstaatlichen privatisieren rationieren mobilisieren stagnieren ' +
  'weiten bündeln durchbluten erschlaffen kontrahieren spannen entspannen bestrahlen absorbieren reflektieren überwintern replizieren codieren kodieren mutieren selektieren kollidieren driften versickern sedimentieren urbanisieren pendeln migrieren annektieren verabschieden ratifizieren proklamieren zensieren deportieren internieren beinhalten erklären ähneln schrumpfen rotieren oszillieren sieden isolieren speisen begünstigen erschweren konsumieren reimen argumentieren interpretieren charakterisieren komponieren musizieren konstruieren addieren subtrahieren multiplizieren dividieren schweben erregen entgiften prallen stauen verdorren holzen ernten melken schlachten nähen schmieden widerlegen beten taufen bekehren verbannen begnadigen belagern versklaven restaurieren';

/** unregelmäßig: Grundform, Gegenwart (er), Vergangenheit (er), Partizip; Mehrzahl der Vergangenheit = Vergangenheit + en */
const STRONG =
  'backen bäckt backte gebacken|befehlen befiehlt befahl befohlen|beginnen beginnt begann begonnen|beißen beißt biss gebissen|bergen birgt barg geborgen|bersten birst barst geborsten|biegen biegt bog gebogen|bieten bietet bot geboten|binden bindet band gebunden|blasen bläst blies geblasen|bleiben bleibt blieb geblieben|braten brät briet gebraten|brechen bricht brach gebrochen|brennen brennt brannte gebrannt|bringen bringt brachte gebracht|' +
  'denken denkt dachte gedacht|dringen dringt drang gedrungen|dürfen darf durfte gedurft|empfangen empfängt empfing empfangen|empfehlen empfiehlt empfahl empfohlen|empfinden empfindet empfand empfunden|erlöschen erlischt erlosch erloschen|essen isst aß gegessen|fahren fährt fuhr gefahren|fallen fällt fiel gefallen|fangen fängt fing gefangen|finden findet fand gefunden|flechten flicht flocht geflochten|fliegen fliegt flog geflogen|fliehen flieht floh geflohen|fließen fließt floss geflossen|fressen frisst fraß gefressen|frieren friert fror gefroren|' +
  'gebären gebärt gebar geboren|geben gibt gab gegeben|gehen geht ging gegangen|gelingen gelingt gelang gelungen|gelten gilt galt gegolten|genießen genießt genoss genossen|geraten gerät geriet geraten|geschehen geschieht geschah geschehen|gewinnen gewinnt gewann gewonnen|gießen gießt goss gegossen|gleichen gleicht glich geglichen|gleiten gleitet glitt geglitten|graben gräbt grub gegraben|greifen greift griff gegriffen|haben hat hatte gehabt|halten hält hielt gehalten|hängen hängt hing gehangen|heben hebt hob gehoben|heißen heißt hieß geheißen|helfen hilft half geholfen|' +
  'kennen kennt kannte gekannt|klingen klingt klang geklungen|kommen kommt kam gekommen|können kann konnte gekonnt|kriechen kriecht kroch gekrochen|laden lädt lud geladen|lassen lässt ließ gelassen|laufen läuft lief gelaufen|leiden leidet litt gelitten|leihen leiht lieh geliehen|lesen liest las gelesen|liegen liegt lag gelegen|lügen lügt log gelogen|meiden meidet mied gemieden|messen misst maß gemessen|misslingen misslingt misslang misslungen|mögen mag mochte gemocht|müssen muss musste gemusst|nehmen nimmt nahm genommen|nennen nennt nannte genannt|' +
  'pfeifen pfeift pfiff gepfiffen|quellen quillt quoll gequollen|raten rät riet geraten|reiben reibt rieb gerieben|reißen reißt riss gerissen|reiten reitet ritt geritten|rennen rennt rannte gerannt|riechen riecht roch gerochen|ringen ringt rang gerungen|rufen ruft rief gerufen|saugen saugt sog gesogen|schaffen schafft schuf geschaffen|scheiden scheidet schied geschieden|scheinen scheint schien geschienen|schieben schiebt schob geschoben|schießen schießt schoss geschossen|schlafen schläft schlief geschlafen|schlagen schlägt schlug geschlagen|schleichen schleicht schlich geschlichen|schließen schließt schloss geschlossen|schmelzen schmilzt schmolz geschmolzen|schneiden schneidet schnitt geschnitten|schreiben schreibt schrieb geschrieben|schreien schreit schrie geschrien|schreiten schreitet schritt geschritten|schweigen schweigt schwieg geschwiegen|schwellen schwillt schwoll geschwollen|schwimmen schwimmt schwamm geschwommen|schwinden schwindet schwand geschwunden|schwingen schwingt schwang geschwungen|schwören schwört schwor geschworen|' +
  'sehen sieht sah gesehen|sein ist war gewesen|senden sendet sandte gesandt|singen singt sang gesungen|sinken sinkt sank gesunken|sitzen sitzt saß gesessen|sollen soll sollte gesollt|sprechen spricht sprach gesprochen|springen springt sprang gesprungen|stechen sticht stach gestochen|stehen steht stand gestanden|stehlen stiehlt stahl gestohlen|steigen steigt stieg gestiegen|sterben stirbt starb gestorben|stinken stinkt stank gestunken|stoßen stößt stieß gestoßen|streichen streicht strich gestrichen|streiten streitet stritt gestritten|tragen trägt trug getragen|treffen trifft traf getroffen|treiben treibt trieb getrieben|treten tritt trat getreten|trinken trinkt trank getrunken|tun tut tat getan|' +
  'verderben verdirbt verdarb verdorben|vergessen vergisst vergaß vergessen|verlieren verliert verlor verloren|verschwinden verschwindet verschwand verschwunden|verzeihen verzeiht verzieh verziehen|wachsen wächst wuchs gewachsen|waschen wäscht wusch gewaschen|weichen weicht wich gewichen|weisen weist wies gewiesen|wenden wendet wandte gewandt|werben wirbt warb geworben|werden wird wurde geworden|werfen wirft warf geworfen|wiegen wiegt wog gewogen|winden windet wand gewunden|wissen weiß wusste gewusst|wollen will wollte gewollt|ziehen zieht zog gezogen|zwingen zwingt zwang gezwungen';

/** untrennbare Vorsilben */
const INSEP = ['be', 'ge', 'er', 'ver', 'zer', 'ent', 'emp', 'miss', 'über', 'unter', 'hinter', 'wider', 'um', 'durch', 'voll'];
/** trennbare Vorsilben: stehen im Hauptsatz am Ende („gibt … ab“), im Nebensatz am Verb („abgibt“) */
export const PARTICLES = new Set(
  'ab an auf aus bei dar ein empor entgegen entzwei fern fest fort frei gegenüber gleich heim her herab heran herauf heraus herbei herein hervor hin hinab hinauf hinaus hinein hinweg hinzu hoch los mit nach nieder statt teil um unter vor voran voraus vorbei weg weiter wieder zu zurück zusammen auseinander aufrecht dagegen zugrunde kund stand bereit bekannt voneinander aneinander aufeinander gefangen still offen übrig'.split(' '),
);

interface Form {
  plural: boolean;
  past: boolean;
  /** Grundform */
  inf: string;
}
const FORMS = new Map<string, Form>();
/** Partizipien („gegründet“, „zerlegt“) – kein gebeugtes Verb, wenn ein Hilfsverb davor steht */
const PARTICIPLES = new Set<string>();

let inf0 = '';
const put = (w: string, plural: boolean, past: boolean) => {
  if (!FORMS.has(w)) FORMS.set(w, { plural, past, inf: inf0 });
};

function weak(inf: string) {
  inf0 = inf;
  const stem = inf.replace(/e?n$/, '');
  const el = /(?:el|er)n$/.test(inf);
  // „atmet“, „arbeitet“: nach d, t und schwieriger Lautfolge steht ein e
  const e = !el && (/[dt]$/.test(stem) || /(?:ch|[bdfgkpstxz])[mn]$/.test(stem)) ? 'e' : '';
  put(`${stem}${e}t`, false, false);
  put(inf, true, false);
  put(`${stem}${e}te`, false, true);
  put(`${stem}${e}ten`, true, true);
  const plain = INSEP.some((p) => inf.startsWith(p) && inf.length > p.length + 4 && p !== 'ge') || /ieren$/.test(inf);
  PARTICIPLES.add(`${plain ? '' : 'ge'}${stem}${e}t`);
}

function strong(line: string) {
  const [inf, pres, past, part] = line.split(' ');
  inf0 = inf;
  put(pres, false, false);
  put(inf === 'sein' ? 'sind' : inf, true, false);
  put(past, false, true);
  put(/e$/.test(past) ? `${past}n` : `${past}en`, true, true);
  PARTICIPLES.add(part);
  if (/^(?:sein|haben|werden|können|müssen|sollen|wollen|dürfen|mögen|tun|backen|beginnen|gewinnen|verlieren|vergessen|verschwinden|empfangen|empfehlen|empfinden|geschehen|gelingen|misslingen|gebären|genießen|erlöschen|verderben|verzeihen|befehlen|essen|wissen)$/.test(inf)) return;
  for (const p of INSEP) {
    inf0 = p + inf;
    put(p + pres, false, false);
    put(p + inf, true, false);
    put(p + past, false, true);
    put(p + (/e$/.test(past) ? `${past}n` : `${past}en`), true, true);
    PARTICIPLES.add(p + part.replace(/^ge(?!r?[aeiou]*nn)/, ''));
  }
}

for (const s of STRONG.split('|')) strong(s);
for (const w of WEAK.split(' ')) weak(w);
inf0 = '';
for (const w of ['könnte', 'müsste', 'sollte', 'würde', 'wäre', 'hätte', 'dürfte']) put(w, false, false);
for (const w of ['könnten', 'müssten', 'würden', 'wären', 'hätten', 'dürften']) put(w, true, false);
inf0 = 'bestehen';
put('bestand', false, true);
put('bestanden', true, true);

/** Diese Wörter sehen aus wie Verbformen, sind im Schulbuch aber meist Eigenschafts- oder Umstandswörter. */
const OTHER = new Set(
  (
    'weite weiten breite breiten leichte leichten gerade geraden bekannt überlegen gelegen vergangen verschieden bescheiden erhaben betroffen verwandt achte achten dichte dichten heute verdient geeignet berühmt beliebt bestimmt bestimmte bestimmten bedeutend entfernt ' +
    'erfahren offen eigen reiche reichen gleiche gleichen festen lauten übrigen kühlen trocknen lockeren besten hungrigen alten kalten harten echten rechten schlechten selten letzten ersten zweiten dritten vierten meisten gesamten bekannten sogenannten genannten guten späten zehnten ' +
    'alte kalte harte echte rechte schlechte letzte erste zweite dritte vierte fünfte sechste siebte zehnte gesamte bekannte sogenannte genannte gute späte beste größte hunderte tausende mitten unten hinten leute gestern sechsten siebten neunten seite mitte bitte öffentlich gebildete gebildeten geschützt geschützte geschützten entwickelte entwickelten organisierte organisierten'
  ).split(' '),
);
/** … und zählen nur dann als Verb, wenn der Satzbau es verlangt */
export const maybeAdjective = (w: string) => OTHER.has(w);

export const verbForm = (w: string): Form | undefined => FORMS.get(w);
export const isParticiple = (w: string) => PARTICIPLES.has(w) || /^(?:ab|an|auf|aus|ein|hin|her|mit|vor|zu|zurück|zusammen|los|fest|statt|teil|heraus|hervor|frei|weg|um|unter|über|nieder|voraus|wieder)ge\p{Ll}{2,}(?:t|en)$/u.test(w) || /^ge\p{Ll}{3,}t$/u.test(w);

const AUX = new Set('ist sind war waren wird werden wurde wurden hat haben hatte hatten kann können konnte konnten muss müssen musste mussten soll sollen sollte sollten will wollen wollte wollten darf dürfen durfte durften könnte könnten würde würden wäre wären'.split(' '));
export const isAux = (w: string) => AUX.has(w);
export const COPULA = /^(?:ist|sind|war|waren)$/;

/** Mehrzahlform? („bilden“, „wurden“, „sind“) */
export const isPlural = (w: string) => FORMS.get(w)?.plural ?? /(?:en|ern|eln|sind)$/.test(w);
