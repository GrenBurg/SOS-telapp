// Datamodel. Let op: er staat hier GEEN materiaaldata, alleen de vorm.

export type RowKind = 'item' | 'kit' | 'case' | 'bag' | 'root';

export interface ListRow {
  id: string;            // stabiel binnen de lijst: "r0001"
  idx: number;           // volgorde in de lijst
  page: number;
  block: string;         // bloktitel zonder "vervolg"
  blockPos: number;      // positie binnen het blok (voor uitlijnen tussen systemen)
  artnr: string;         // zoals op de lijst (genormaliseerde koppeltekens)
  desc: string;
  sap: string;
  qty: number;
  serial: string;
  tag: string;           // eerste deel Bijzonderheden: Kit, Bag, In Bag, Case, REFL, SK Ku, Pocket 1 ...
  door: string;          // "Door 1", "Door 12", ...
  remark: string;        // vrije tekst (lange opmerking, aantal pagina's)
  nvt: boolean;
  nvtReason?: 'slash' | 'qty0' | 'manual';
  filledFrom?: string;   // systeemnummer waaruit een lege n.v.t.-regel is aangevuld
  kind: RowKind;
  parentId?: string;
  location: string;      // groep voor het tellen: deur, pocket of kit
  corrections: string[]; // toegepaste correcties (leesbaar)
  warnings: string[];
  raw: string[];         // ruwe celtekst per kolom, voor het controlescherm
  manualParent?: boolean; // ouder handmatig gekozen in het controlescherm: niet automatisch wijzigen
  edited?: boolean;       // handmatig aangepast in het controlescherm
}

export interface SystemList {
  id: string;            // "sys-04"
  systemNr: string;      // "04"
  title: string;         // titel van het eerste blok
  equipment: string;
  artikelnr: string;
  datum: string;
  sourceFile: string;
  profileId: string;
  importedAt: string;
  rows: ListRow[];
  warnings: string[];
}

export interface ListSummary {
  systemNr: string;
  rows: number;
  active: number;
  nvt: number;
  nvtFilled: number;
  serials: number;
  withoutArtnr: number;
  kits: number;
  bags: number;
  cases: number;
  locations: number;
  corrections: number;
  warnings: number;
}
