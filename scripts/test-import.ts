// Draait de importer op alle PDF's in testdata/ en toont een samenvatting per systeem.
// Gebruik: npx tsx scripts/test-import.ts [--rows 04] [--warn]
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { parsePdf, finalizeLists, summarize } from '../src/parser/index';
import { depthOf } from '../src/parser/nesting';

const dir = path.resolve('testdata');
const files = fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.pdf')).sort();
const args = process.argv.slice(2);
const corrFile = path.join(dir, 'corrections.json'); // lokaal, niet in git
const corrections = fs.existsSync(corrFile) ? JSON.parse(fs.readFileSync(corrFile, 'utf8')) : [];
const lists = [];
for (const f of files) lists.push(await parsePdf(pdfjs as any, new Uint8Array(fs.readFileSync(path.join(dir, f))), f, undefined, corrections));
finalizeLists(lists, lists);

console.table(lists.map(summarize));
for (const l of lists) {
  console.log(`\n#${l.systemNr} "${l.title}" equipment ${l.equipment}, datum ${l.datum}`);
  for (const w of l.warnings) console.log('  ! ' + w);
  if (args.includes('--warn')) for (const r of l.rows) for (const w of r.warnings) console.log(`  ${r.id} p${r.page} ${r.artnr} ${r.desc}: ${w}`);
  const corr = l.rows.filter(r => r.corrections.some(c => !c.includes('dito')));
  for (const r of corr) console.log(`  * ${r.artnr} ${r.desc}: ${r.corrections.join('; ')}`);
}
const ri = args.indexOf('--rows');
if (ri >= 0) {
  const l = lists.find(x => x.systemNr === args[ri + 1])!;
  for (const r of l.rows) {
    const ind = '  '.repeat(depthOf(l, r));
    console.log(`${r.id} ${r.nvt ? (r.filledFrom ? 'nvt<' + r.filledFrom : 'NVT  ') : '     '} ${r.kind.padEnd(4)} ${ind}${r.artnr} | ${r.desc} | ${r.sap} | ${r.qty} | ${r.serial} | ${r.tag} | ${r.door} | ${r.remark} @${r.location}${r.warnings.length ? ' !' + r.warnings.join(';') : ''}`);
  }
}
