// Lege n.v.t.-regels ("/ / /") aanvullen vanuit andere lijsten met hetzelfde sjabloon.
// Uitlijning op (blok, positie in blok); alleen als het blok in beide lijsten even lang is.
import type { SystemList } from '../model/types';

const blockSizes = (l: SystemList) => {
  const m = new Map<string, number>();
  for (const r of l.rows) m.set(r.block, (m.get(r.block) ?? 0) + 1);
  return m;
};

export function fillNvtRows(target: SystemList, donors: SystemList[]): void {
  const tSizes = blockSizes(target);
  const usable = donors
    .filter(d => d.id !== target.id && d.profileId === target.profileId)
    .map(d => ({ d, sizes: blockSizes(d), byKey: new Map(d.rows.map(r => [`${r.block}#${r.blockPos}`, r])) }));
  const mismatch = new Set<string>();
  const empty = new Map<string, number>();

  for (const r of target.rows) {
    if (r.nvtReason !== 'slash' || r.artnr || r.desc) continue;
    let filled = false;
    for (const u of usable) {
      if (u.sizes.get(r.block) !== tSizes.get(r.block)) { mismatch.add(r.block); continue; }
      const src = u.byKey.get(`${r.block}#${r.blockPos}`);
      if (!src || (src.nvtReason === 'slash' && !src.artnr && !src.desc) || src.filledFrom) continue;
      r.artnr = src.artnr; r.desc = src.desc; r.sap = src.sap; r.qty = src.qty;
      r.tag = src.tag; r.door = src.door; r.remark = src.remark;
      r.filledFrom = u.d.systemNr;
      filled = true;
      break;
    }
    if (!filled) empty.set(r.block, (empty.get(r.block) ?? 0) + 1);
  }
  for (const [b, n] of empty) target.warnings.push(`Blok "${b}": ${n} n.v.t.-regel(s) zonder inhoud, in geen enkele lijst ingevuld.`);
  for (const b of mismatch) {
    const msg = `Blok "${b}" heeft een ander aantal regels dan in een andere lijst; daar niet aangevuld.`;
    if (!target.warnings.includes(msg)) target.warnings.push(msg);
  }
}

/** Eerder aangevulde regels weer leegmaken (voor opnieuw aanvullen). */
export function clearFilled(target: SystemList): void {
  for (const r of target.rows) {
    if (!r.filledFrom) continue;
    r.artnr = r.desc = r.sap = r.tag = r.door = r.remark = '';
    r.qty = 0; r.filledFrom = undefined;
  }
  target.warnings = target.warnings.filter(w => !w.includes('ander aantal regels') && !w.includes('zonder inhoud'));
}
