// Geclassificeerde regels -> SystemList (nog zonder nesting).
import type { ListRow, SystemList } from '../model/types';
import type { LayoutLine } from './layout';
import type { Correction, ImportProfile } from './profile';
import { normDoor, normText, partKey } from './normalize';

const SAP_OK = /^(\d{11}|"( ")?|niet in SAP|0)$/i;
const isSlashWord = (w: string) => /^\//.test(w);

/** Bijzonderheden opsplitsen in tag / deur / opmerking. */
export function splitRemarks(raw: string): { tag: string; door: string; remark: string } {
  let rest = normText(raw);
  let door = '';
  const dm = /\bdoor\s*\d+/i.exec(rest);
  if (dm) { door = normDoor(dm[0]); rest = normText(rest.replace(dm[0], ' ')); }
  const pm = /^pocket\s*(\d+)\s*\/\s*(\d+)\s*pag\.?$/i.exec(rest);
  if (pm) return { tag: `Pocket ${pm[1]}`, door, remark: `${pm[2]} pag.` };
  if (rest === '/' ) rest = '';
  // Korte tekst = label (Kit, In Bag, REFL, SK Ku, ...), lange tekst = opmerking.
  if (rest && (rest.split(' ').length > 3 || rest.length > 16)) return { tag: '', door, remark: rest };
  return { tag: rest, door, remark: '' };
}

function parseQty(s: string | undefined): number | null {
  if (!s) return null;
  const m = /^\d+$/.exec(s.trim());
  return m ? parseInt(m[0], 10) : null;
}

export function interpret(lines: LayoutLine[], p: ImportProfile, sourceFile: string, extra: Correction[] = []): SystemList {
  const corrections = [...p.corrections, ...extra];
  const metaText = lines.filter(l => l.type === 'meta').map(l => l.text).join(' \n ');
  const pick = (r: RegExp) => (r.exec(metaText)?.[1] ?? '').trim();
  const systemNr = pick(p.meta.systemNr).padStart(2, '0');
  const list: SystemList = {
    id: `sys-${systemNr || Date.now()}`,
    systemNr,
    title: '',
    equipment: pick(p.meta.equipment),
    artikelnr: pick(p.meta.artikelnr),
    datum: pick(p.meta.datum),
    sourceFile,
    profileId: p.id,
    importedAt: new Date().toISOString(),
    rows: [],
    warnings: [],
  };
  if (!systemNr) list.warnings.push('Systeemnummer niet gevonden in de kop van de lijst.');

  let block = '';
  let blockPos = 0;
  let lastSap = '';
  for (const l of lines) {
    if (l.type === 'title') {
      const t = normText(l.text.replace(p.continuationPattern, ''));
      if (t !== block) { block = t; blockPos = 0; }
      if (!list.title) list.title = t;
      continue;
    }
    if (l.type !== 'data') continue;
    const c = l.cells;
    const idx = list.rows.length;
    const row: ListRow = {
      id: `r${String(idx + 1).padStart(4, '0')}`,
      idx, page: l.page, block, blockPos: blockPos++,
      artnr: '', desc: '', sap: '', qty: 0, serial: '', tag: '', door: '', remark: '',
      nvt: false, kind: 'item', location: '', corrections: [], warnings: [],
      raw: [c.artnr ?? '', c.desc ?? '', c.sap ?? '', c.qty ?? '', c.in ?? '', c.out ?? '', c.serial ?? '', c.remarks ?? ''],
    };
    if (l.slash) {
      row.nvt = true; row.nvtReason = 'slash';
      list.rows.push(row);
      continue;
    }
    row.artnr = normText(c.artnr ?? '');
    row.desc = normText(c.desc ?? '');
    // Gedeeltelijk doorgestreept: geen aantal en wel "/" in de regel -> n.v.t.
    const struck = isSlashWord(row.artnr || '/') && isSlashWord(row.desc || '/') && (!!row.artnr || !!row.desc);
    const partialSlash = struck || (parseQty(c.qty) === null && l.text.split(' ').some(isSlashWord));
    if (isSlashWord(row.artnr)) row.artnr = '';
    if (isSlashWord(row.desc)) row.desc = '';
    row.serial = normText(c.serial ?? '').replace(/^\/$/, '');
    const r = splitRemarks(c.remarks ?? '');
    row.tag = r.tag; row.door = r.door; row.remark = r.remark;

    // SAP, inclusief dito-teken.
    const sap = normText(c.sap ?? '');
    if (/^"/.test(sap)) {
      row.sap = lastSap;
      row.corrections.push('SAP-nummer overgenomen van de regel erboven (dito)');
    } else {
      row.sap = sap === '/' || sap === '0' ? '' : sap;
      if (/^\d{11}$/.test(sap)) lastSap = sap;
    }
    if (sap && !SAP_OK.test(sap) && sap !== '/') row.warnings.push(`SAP-kolom onverwacht: "${sap}"`);

    const q = parseQty(c.qty);
    if (partialSlash) {
      row.nvt = true; row.nvtReason = 'slash'; row.qty = 0;
      if (row.artnr || row.desc) row.warnings.push('Gedeeltelijk doorgestreept (geen aantal): als n.v.t. gezien, controleer');
      else if (parseQty(c.qty)) row.warnings.push(`Doorgestreept, maar aantal ${c.qty} ingevuld: als n.v.t. gezien, controleer`);
      list.rows.push(row);
      continue;
    }
    if (q === null) {
      row.qty = 0;
      row.warnings.push(c.qty ? `Aantal niet leesbaar: "${c.qty}"` : 'Geen aantal');
    } else row.qty = q;
    if (q === 0) { row.nvt = true; row.nvtReason = 'qty0'; }

    if (row.artnr && /\?/.test(row.artnr)) {
      row.warnings.push(`Artikelnummer onbekend op de lijst ("${row.artnr}")`);
    }
    if (!row.artnr && !row.desc) row.warnings.push('Lege regel');

    for (const corr of corrections) {
      if (!corr.whenArtnr) continue;
      if (partKey(row.artnr) !== partKey(corr.whenArtnr)) continue;
      if (corr.whenDescContains && !row.desc.toLowerCase().includes(corr.whenDescContains.toLowerCase())) continue;
      if (corr.setArtnr) row.artnr = corr.setArtnr;
      if (corr.setDesc) row.desc = corr.setDesc;
      row.corrections.push(corr.note);
    }
    list.rows.push(row);
  }
  return list;
}
