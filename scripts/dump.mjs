import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
const [file, pageNo] = process.argv.slice(2);
const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(file)) }).promise;
const page = await doc.getPage(+pageNo);
const tc = await page.getTextContent();
const rows = new Map();
for (const it of tc.items) { if (!it.str.trim()) continue; const y = Math.round(it.transform[5]); (rows.get(y) || rows.set(y, []).get(y)).push(it); }
for (const [y, its] of [...rows].sort((a,b)=>b[0]-a[0])) console.log(y, its.sort((a,b)=>a.transform[4]-b.transform[4]).map(i => `${i.transform[4].toFixed(0)}:${i.str}`).join(' | '));
