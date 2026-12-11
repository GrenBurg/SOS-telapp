// Importprofielen: alles wat sjabloon-specifiek is, staat hier.
// Een nieuwe lijst (andere schotel, ander sjabloon) = een nieuw profiel, geen nieuwe parser.

export type ColKey = 'artnr' | 'desc' | 'sap' | 'qty' | 'in' | 'out' | 'serial' | 'remarks';

export interface ColumnDef {
  key: ColKey;
  /** Koptekst(en) waaraan de kolom in de kopregel herkend wordt (begin van de tekst). */
  headers: string[];
  /** Kolom begint op x(kop) + offset (pt). Negatief = iets links van de kop. */
  startOffset: number;
}

export interface Correction {
  /** Voorwaarden (alle moeten kloppen). Tekst wordt genormaliseerd vergeleken. */
  whenArtnr: string;
  whenDescContains?: string;
  setArtnr?: string;
  setDesc?: string;
  note: string;
}

export interface ImportProfile {
  id: string;
  name: string;
  columns: ColumnDef[];
  /** Minimaal aantal kolomkoppen dat op één regel moet staan om een kopregel te zijn. */
  headerMinMatches: number;
  /** Tekst binnen deze verticale afstand (pt) hoort bij dezelfde regel. */
  lineTolerance: number;
  /** Stukjes tekst met een kleinere tussenruimte (pt) vormen één woord. */
  wordGap: number;
  /** Regels die met deze tekst beginnen zijn voetteksten. */
  footerPatterns: RegExp[];
  /** Vanaf een regel die met deze tekst begint, stopt de tabel (onderteken-blok). */
  stopPatterns: RegExp[];
  /** Achtervoegsel van een vervolgtitel ("... vervolg"). */
  continuationPattern: RegExp;
  /** Bloktitels die een spare-kit zijn: eerste regel = de kit, de rest hoort erin. */
  rootBlockPattern: RegExp;
  meta: {
    systemNr: RegExp;
    equipment: RegExp;
    artikelnr: RegExp;
    datum: RegExp;
  };
  corrections: Correction[];
}

export const RCT_V16: ImportProfile = {
  id: 'rct-v1.6',
  name: 'Tellijst RCT V1.6 (LCW Dongen)',
  columns: [
    { key: 'artnr', headers: ['Artikelnummer'], startOffset: 0 },
    { key: 'desc', headers: ['Omschrijving'], startOffset: -6 },
    { key: 'sap', headers: ['SAP'], startOffset: -15 },
    { key: 'qty', headers: ['Aantal'], startOffset: -6 },
    { key: 'in', headers: ['In'], startOffset: -3 },
    { key: 'out', headers: ['Uit'], startOffset: -2 },
    { key: 'serial', headers: ['Serienummer'], startOffset: -5 },
    { key: 'remarks', headers: ['Bijzonderheden'], startOffset: -6 },
  ],
  headerMinMatches: 4,
  lineTolerance: 4,
  wordGap: 1.2,
  footerPatterns: [/^Tellijst RCT V\d/i, /^LCW Dongen Versie/i],
  stopPatterns: [/^Opmerkingen\s*:/i],
  continuationPattern: /\s+vervolg$/i,
  rootBlockPattern: /^KIT SPARES\b/i,
  meta: {
    systemNr: /#\s*0*(\d+)/,
    equipment: /Equipment\s+(\S+)/i,
    artikelnr: /Artikelnr\.?\s+(\S+)/i,
    datum: /Datum\s*:\s*(\d{1,2}-\d{1,2}-\d{2,4})/i,
  },
  corrections: [], // correctieregels staan lokaal (IndexedDB), niet in de openbare code
};

export const PROFILES: ImportProfile[] = [RCT_V16];
