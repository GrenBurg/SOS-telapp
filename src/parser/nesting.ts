// Nesting case -> kit -> bag -> item afleiden uit volgorde + Bijzonderheden.
import type { ListRow, RowKind, SystemList } from '../model/types';
import type { ImportProfile } from './profile';

interface Frame { row: ListRow; kind: RowKind; }

const isBagDesc = (r: ListRow) => /^bag\b/i.test(r.desc);
const isCaseDesc = (r: ListRow) => /^case\b/i.test(r.desc);

export function applyNesting(list: SystemList, p: ImportProfile): void {
  const byId = new Map(list.rows.map(r => [r.id, r]));
  let block = '';
  let root: ListRow | undefined;
  let stack: Frame[] = [];
  let spareGroup: ListRow | undefined;
  let lastTop: ListRow | undefined;            // laatste regel op hoofdniveau met een deur
  let tagGroup: ListRow | undefined;           // kit-regel + volgende regels met hetzelfde label/deur
  const STRUCT = /^(kit|case|bag|in bag|in case|kit in case|spare|pocket \d+)$/i;

  const nearest = (...kinds: RowKind[]) => {
    for (let i = stack.length - 1; i >= 0; i--) if (kinds.includes(stack[i].kind)) return stack[i];
    return undefined;
  };
  const popTo = (f: Frame | undefined) => { if (!f) { stack = []; return; } stack = stack.slice(0, stack.indexOf(f) + 1); };

  const manual = new Map(list.rows.filter(r => r.manualParent).map(r => [r.id, r.parentId]));
  for (const r of list.rows) {
    r.kind = 'item';
    r.parentId = undefined;
    if (r.block !== block) {
      block = r.block; stack = []; spareGroup = undefined; root = undefined; lastTop = undefined; tagGroup = undefined;
      if (p.rootBlockPattern.test(block)) { root = r; r.kind = 'root'; continue; }
    }
    // Lege n.v.t.-regel (niet aangevuld): hangt onder de huidige context.
    if (r.nvt && !r.tag && !r.door) {
      r.parentId = (stack[stack.length - 1]?.row ?? root)?.id;
      continue;
    }
    const t = r.tag.toLowerCase();
    const base = root?.id;
    let parent: ListRow | undefined;

    if (t === 'in bag') {
      const f = nearest('bag') ?? nearest('kit', 'case');
      parent = f?.row;
      if (!f) r.warnings.push('"In Bag" zonder bovenliggende tas');
    } else if (t === 'kit in case') {
      const f = nearest('case'); popTo(f); parent = f?.row;
      r.kind = 'kit'; stack.push({ row: r, kind: 'kit' });
    } else if (isBagDesc(r) && (t === 'bag' || t === 'in case')) {
      if (t === 'in case') { const f = nearest('case'); const k = nearest('kit'); const pf = k && f && stack.indexOf(k) > stack.indexOf(f) ? k : f; popTo(pf); parent = pf?.row; }
      else {
        let f = nearest('kit', 'case');
        // Tas zonder deur direct na een regel mét deur: die regel is de kit.
        if (!f && !r.door && lastTop && list.rows[r.idx - 1] === lastTop) {
          lastTop.kind = 'kit'; f = { row: lastTop, kind: 'kit' }; stack = [f];
        }
        popTo(f); parent = f?.row;
      }
      r.kind = 'bag'; stack.push({ row: r, kind: 'bag' });
    } else if (t === 'in case') {
      const f = nearest('case'); popTo(f); parent = f?.row;
      if (!f) r.warnings.push('"In Case" zonder bovenliggende koffer');
    } else if (t === 'kit') {
      stack = []; parent = undefined;
      r.kind = 'kit'; stack.push({ row: r, kind: 'kit' });
    } else if (t === 'case' && !r.door && nearest('kit')) {
      const f = nearest('kit')!; popTo(f); parent = f.row; // koffer van de kit
      r.kind = 'case'; stack.push({ row: r, kind: 'case' });
    } else if (t === 'case') {
      stack = []; parent = undefined;
      r.kind = 'case'; stack.push({ row: r, kind: 'case' });
    } else if (t === 'bag') {
      stack = []; r.kind = 'bag'; stack.push({ row: r, kind: 'bag' });
    } else if (!t && !r.door && isCaseDesc(r) && stack.length === 1 && stack[0].kind === 'case') {
      parent = stack[0].row; // de fysieke koffer van een kit-in-koffer
    } else if (t === 'spare') {
      if (r.door) { stack = []; spareGroup = r; r.kind = 'kit'; }
      else parent = spareGroup;
    } else if (t && r.door && tagGroup && tagGroup.tag === r.tag && tagGroup.door === r.door) {
      parent = tagGroup; tagGroup.kind = 'kit'; stack = [];
    } else {
      stack = [];
      if (t && r.door && !STRUCT.test(t) && /\bkit\b/i.test(r.desc)) tagGroup = r;
    }
    lastTop = !parent && r.door && r.kind === 'item' ? r : undefined;
    if (tagGroup && r.tag !== tagGroup.tag) tagGroup = undefined;
    r.parentId = (parent ?? (base ? byId.get(base) : undefined))?.id;
  }

  // Handmatig gekozen ouders gaan voor; een gekozen ouder wordt minstens een kit.
  for (const [id, pid] of manual) {
    const r = byId.get(id)!; r.parentId = pid;
    const par = pid ? byId.get(pid) : undefined;
    if (par && par.kind === 'item') par.kind = 'kit';
  }

  // Locaties: eigen deur, anders pocket, anders die van de ouder, anders "los in de container".
  const loc = (r: ListRow, depth = 0): string => {
    if (r.door) return r.door;
    if (/^pocket \d+/i.test(r.tag)) return `Documenten ${r.tag}`;
    if (r.kind === 'root') return r.block;
    const par = r.parentId ? byId.get(r.parentId) : undefined;
    if (par && depth < 20) return loc(par, depth + 1);
    // Los onderdeel mét serienummer maar zonder deur/label = het systeem of de container zelf.
    if (r.serial && !r.tag && r.kind === 'item') return 'Container (buitenkant)';
    return 'Los in de container';
  };
  for (const r of list.rows) r.location = loc(r);
}

/** Diepte in de boom (voor inspringen). */
export function depthOf(list: SystemList, r: ListRow): number {
  const byId = new Map(list.rows.map(x => [x.id, x]));
  let d = 0; let cur = r;
  while (cur.parentId && d < 20) { const p = byId.get(cur.parentId); if (!p) break; cur = p; d++; }
  return d;
}
