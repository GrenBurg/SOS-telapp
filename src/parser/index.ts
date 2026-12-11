// Publieke API van de importer.
import type { ListSummary, SystemList } from '../model/types';
import { layoutPages, type PageText } from './layout';
import { interpret } from './interpret';
import { applyNesting } from './nesting';
import { clearFilled, fillNvtRows } from './fillNvt';
import { PROFILES, type Correction, type ImportProfile } from './profile';

/** Minimale vorm van pdf.js die we nodig hebben (browser- en Node-build). */
export interface PdfJsLike {
  getDocument(src: { data: Uint8Array; verbosity?: number }): { promise: Promise<any> };
}

export async function extractPdfText(pdfjs: PdfJsLike, data: Uint8Array): Promise<PageText[]> {
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  const pages: PageText[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    pages.push({
      pageNo: n,
      items: tc.items
        .filter((i: any) => typeof i.str === 'string')
        .map((i: any) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width })),
    });
  }
  await (doc.cleanup?.() ?? doc.loadingTask?.destroy?.());
  return pages;
}

export async function parsePdf(
  pdfjs: PdfJsLike, data: Uint8Array, fileName: string,
  profile: ImportProfile = PROFILES[0], corrections: Correction[] = [],
): Promise<SystemList> {
  const pages = await extractPdfText(pdfjs, data);
  return interpret(layoutPages(pages, profile), profile, fileName, corrections);
}

/** Na import: n.v.t.-regels aanvullen uit de andere lijsten en de nesting bepalen. */
export function finalizeLists(targets: SystemList[], all: SystemList[]): void {
  for (const t of targets) {
    const profile = PROFILES.find(p => p.id === t.profileId) ?? PROFILES[0];
    clearFilled(t);
    fillNvtRows(t, all);
    applyNesting(t, profile);
  }
}

export function summarize(l: SystemList): ListSummary {
  const rows = l.rows;
  return {
    systemNr: l.systemNr,
    rows: rows.length,
    active: rows.filter(r => !r.nvt).length,
    nvt: rows.filter(r => r.nvt).length,
    nvtFilled: rows.filter(r => r.filledFrom).length,
    serials: rows.filter(r => !r.nvt && r.serial).length,
    withoutArtnr: rows.filter(r => !r.nvt && !r.artnr).length,
    kits: rows.filter(r => !r.nvt && (r.kind === 'kit' || r.kind === 'root')).length,
    bags: rows.filter(r => !r.nvt && r.kind === 'bag').length,
    cases: rows.filter(r => !r.nvt && r.kind === 'case').length,
    locations: new Set(rows.filter(r => !r.nvt).map(r => r.location)).size,
    corrections: rows.filter(r => r.corrections.length).length,
    warnings: l.warnings.length + rows.filter(r => r.warnings.length).length,
  };
}

export { PROFILES };
export type { Correction, ImportProfile };
