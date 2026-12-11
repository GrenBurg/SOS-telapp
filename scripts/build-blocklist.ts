// Bouwt een LOKALE blokkeerlijst (.git/sos-blocklist.txt) met alle artikel-, SAP-, serie- en
// equipmentnummers uit de PDF's in testdata/. De pre-commit-hook weigert commits waarin
// een van deze nummers voorkomt. Het bestand staat in .git/ en gaat dus nooit mee in de repo.
// Gebruik: npm run blocklist
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { parsePdf } from '../src/parser/index';

const dir = path.resolve('testdata');
const tokens = new Set<string>();
const add = (s: string) => { for (const t of s.split(/\s+/)) if (t.length >= 5 && /\d/.test(t) && /^[\w.\-\/#]+$/.test(t)) tokens.add(t); };
for (const f of fs.readdirSync(dir).filter(f => /\.pdf$/i.test(f))) {
  const l = await parsePdf(pdfjs as any, new Uint8Array(fs.readFileSync(path.join(dir, f))), f);
  add(l.equipment); add(l.artikelnr);
  for (const r of l.rows) { add(r.artnr); add(r.sap); add(r.serial); }
}
const out = path.resolve('.git', 'sos-blocklist.txt');
fs.writeFileSync(out, [...tokens].sort().join('\n') + '\n');
console.log(`${tokens.size} nummers in ${out}`);
