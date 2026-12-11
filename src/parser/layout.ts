// Positie-gebaseerde tabelherkenning: tekststukjes -> woorden -> regels -> cellen.
import type { ColKey, ImportProfile } from './profile';
import { normText } from './normalize';

export interface TextItem { str: string; x: number; y: number; w: number; }
export interface PageText { pageNo: number; items: TextItem[]; }

interface Word { text: string; x: number; end: number; }
interface Line { y: number; words: Word[]; text: string; }

export type Cells = Partial<Record<ColKey, string>>;

export type LayoutLine =
  | { type: 'meta'; page: number; text: string }
  | { type: 'title'; page: number; text: string }
  | { type: 'header'; page: number; text: string }
  | { type: 'data'; page: number; text: string; cells: Cells; slash: boolean };

interface Boundary { key: ColKey; start: number; }

/** Stukjes tekst op één regel samenvoegen tot woorden. */
function toLines(items: TextItem[], p: ImportProfile): Line[] {
  const sorted = items.filter(i => i.str.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: TextItem[][] = [];
  for (const it of sorted) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(g[0].y - it.y) <= p.lineTolerance) g.push(it);
    else groups.push([it]);
  }
  return groups.map(g => {
    g.sort((a, b) => a.x - b.x);
    const words: Word[] = [];
    for (const it of g) {
      const last = words[words.length - 1];
      // Leidende spaties in een stukje = echte woordgrens.
      if (last && it.x - last.end < p.wordGap && !/^\s/.test(it.str)) {
        last.text += it.str;
        last.end = Math.max(last.end, it.x + it.w);
      } else {
        words.push({ text: it.str, x: it.x, end: it.x + it.w });
      }
    }
    for (const w of words) w.text = normText(w.text);
    const ws = words.filter(w => w.text !== '');
    return { y: g[0].y, words: ws, text: ws.map(w => w.text).join(' ') };
  });
}

function headerBoundaries(line: Line, p: ImportProfile): Boundary[] | null {
  const found: Boundary[] = [];
  for (const col of p.columns) {
    const w = line.words.find(w => col.headers.some(h => w.text.toLowerCase().startsWith(h.toLowerCase())));
    if (w) found.push({ key: col.key, start: w.x + col.startOffset });
  }
  if (found.length < p.headerMinMatches) return null;
  found.sort((a, b) => a.start - b.start);
  found[0].start = -Infinity; // eerste kolom pakt alles links
  return found;
}

/** Een stuk tekst dat over de grens van de omschrijving-kolom loopt (artikelnummer en eerste woord in één stuk) splitsen. */
function splitAcross(words: Word[], bounds: Boundary[]): Word[] {
  const desc = bounds.find(b => b.key === 'desc');
  if (!desc || !isFinite(desc.start)) return words;
  const out: Word[] = [];
  for (const w of words) {
    if (w.x < desc.start && w.end > desc.start + 4 && w.text.includes(' ')) {
      const cw = (w.end - w.x) / w.text.length;
      let best = -1, bestD = Infinity;
      for (let i = 0; i < w.text.length; i++) if (w.text[i] === ' ') {
        const d = Math.abs(w.x + i * cw - desc.start);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best > 0) {
        out.push({ text: w.text.slice(0, best), x: w.x, end: w.x + best * cw });
        out.push({ text: w.text.slice(best + 1), x: Math.max(desc.start, w.x + (best + 1) * cw), end: w.end });
        continue;
      }
    }
    out.push(w);
  }
  return out;
}

function assignCells(line: Line, bounds: Boundary[]): Cells {
  const cells: Cells = {};
  for (const w of splitAcross(line.words, bounds)) {
    let key = bounds[0].key;
    for (const b of bounds) if (w.x >= b.start) key = b.key;
    // Lange vrije tekst die in de smalle In/Uit/Serie-kolommen begint = opmerking.
    if ((key === 'in' || key === 'out') && (w.text.includes(' ') || w.text.length > 4)) key = 'remarks';
    cells[key] = cells[key] ? `${cells[key]} ${w.text}` : w.text;
  }
  return cells;
}

/** Alle pagina's -> geclassificeerde regels. */
export function layoutPages(pages: PageText[], p: ImportProfile): LayoutLine[] {
  const out: LayoutLine[] = [];
  let bounds: Boundary[] | null = null;
  let stopped = false;
  for (const page of pages) {
    const lines = toLines(page.items, p);
    // Bepaal vooraf welke regels kopregels zijn (voor titel-herkenning).
    const hdr = lines.map(l => headerBoundaries(l, p));
    for (let i = 0; i < lines.length && !stopped; i++) {
      const l = lines[i];
      if (p.stopPatterns.some(r => r.test(l.text))) { stopped = true; break; }
      if (p.footerPatterns.some(r => r.test(l.text))) continue;
      if (hdr[i]) { bounds = hdr[i]; out.push({ type: 'header', page: page.pageNo, text: l.text }); continue; }
      if (hdr[i + 1] || (bounds && p.continuationPattern.test(l.text) && !/\d{11}/.test(l.text))) {
        out.push({ type: 'title', page: page.pageNo, text: l.text }); continue;
      }
      if (!bounds) { out.push({ type: 'meta', page: page.pageNo, text: l.text }); continue; }
      const cells = assignCells(l, bounds);
      const slash = l.words.length > 0 && l.words.every(w => /^\/+$/.test(w.text));
      out.push({ type: 'data', page: page.pageNo, text: l.text, cells, slash });
    }
    // Kolomgrenzen lopen door over de paginagrens (tabellen lopen door zonder kopregel).
    if (stopped) break;
  }
  return out;
}
