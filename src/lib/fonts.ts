// Self-hosted fonts (no requests to Google at runtime -> GDPR friendly).
// Slide fonts are not preloaded; browsers only download the ones a deck uses.
import {
  Archivo,
  DM_Sans,
  Fraunces,
  Funnel_Display,
  Hanken_Grotesk,
  IBM_Plex_Sans,
  Instrument_Sans,
  Inter,
  JetBrains_Mono,
  Manrope,
  Newsreader,
  Outfit,
  Playfair_Display,
  Schibsted_Grotesk,
  Source_Serif_4,
  Space_Grotesk,
} from "next/font/google";

const schibsted = Schibsted_Grotesk({ subsets: ["latin"], variable: "--f-schibsted", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--f-jetbrains", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--f-inter", display: "swap", preload: false });
const manrope = Manrope({ subsets: ["latin"], variable: "--f-manrope", display: "swap", preload: false });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--f-dmsans", display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--f-spacegrotesk", display: "swap", preload: false });
const plex = IBM_Plex_Sans({ subsets: ["latin"], variable: "--f-plex", display: "swap", preload: false, weight: ["400", "500", "600", "700"] });
const archivo = Archivo({ subsets: ["latin"], variable: "--f-archivo", display: "swap", preload: false });
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--f-instrument", display: "swap", preload: false });
const outfit = Outfit({ subsets: ["latin"], variable: "--f-outfit", display: "swap", preload: false });
const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--f-hanken", display: "swap", preload: false });
const funnel = Funnel_Display({ subsets: ["latin"], variable: "--f-funnel", display: "swap", preload: false });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--f-fraunces", display: "swap", preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--f-playfair", display: "swap", preload: false });
const sourceSerif = Source_Serif_4({ subsets: ["latin"], variable: "--f-sourceserif", display: "swap", preload: false });
const newsreader = Newsreader({ subsets: ["latin"], variable: "--f-newsreader", display: "swap", preload: false });

export const fontVariables = [
  schibsted,
  jetbrains,
  inter,
  manrope,
  dmSans,
  spaceGrotesk,
  plex,
  archivo,
  instrument,
  outfit,
  hanken,
  funnel,
  fraunces,
  playfair,
  sourceSerif,
  newsreader,
]
  .map((f) => f.variable)
  .join(" ");
