import { useState } from 'preact/hooks';
import type { SystemList } from '../model/types';
import { finalizeLists, parsePdf, PROFILES, summarize, type Correction } from '../parser';
import { CorrectionsEditor } from './CorrectionsEditor';

interface Props {
  stored: SystemList[];
  drafts: SystemList[];
  setDrafts(f: (d: SystemList[]) => SystemList[]): void;
  onReview(l: SystemList): void;
}

export function ImportView({ stored, drafts, setDrafts, onReview }: Props) {
  const [profileId, setProfileId] = useState(PROFILES[0].id);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const [corrections, setCorrections] = useState<Correction[]>([]);

  const handle = async (files: FileList | File[]) => {
    const pdfs = [...files].filter(f => /\.pdf$/i.test(f.name));
    if (!pdfs.length) { setErrors(['Kies één of meer PDF-bestanden.']); return; }
    const { pdfjs } = await import('../pdf');
    const profile = PROFILES.find(p => p.id === profileId)!;
    const parsed: SystemList[] = [];
    const errs: string[] = [];
    for (const f of pdfs) {
      setBusy(`Inlezen: ${f.name}`);
      try {
        parsed.push(await parsePdf(pdfjs as any, new Uint8Array(await f.arrayBuffer()), f.name, profile, corrections));
      } catch (e) {
        errs.push(`${f.name}: ${(e as Error).message}`);
      }
    }
    // Aanvullen met alles wat we kennen: deze import, eerdere concepten en opgeslagen lijsten.
    const others = [...drafts, ...stored].filter(o => !parsed.some(p => p.id === o.id));
    finalizeLists(parsed, [...parsed, ...others]);
    setDrafts(d => [...d.filter(x => !parsed.some(p => p.id === x.id)), ...parsed]);
    setErrors(errs);
    setBusy('');
  };

  return (
    <section>
      <div class="bar">
        <h2>Tellijsten importeren</h2>
        <span class="grow" />
        <label>Sjabloon&nbsp;
          <select value={profileId} onChange={e => setProfileId((e.target as HTMLSelectElement).value)}>
            {PROFILES.map(p => <option value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <label
        class={`drop ${over ? 'over' : ''}`}
        onDragOver={e => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); if (e.dataTransfer?.files) handle(e.dataTransfer.files); }}
      >
        <input type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { const t = e.target as HTMLInputElement; if (t.files) handle(t.files); t.value = ''; }} />
        <b>Sleep PDF-tellijsten hierheen</b> of klik om te kiezen (meerdere tegelijk mag).
        <small>De bestanden worden alleen op deze laptop gelezen en niet verstuurd.</small>
      </label>
      <CorrectionsEditor onChange={setCorrections} />
      {busy && <p class="busy">{busy}…</p>}
      {errors.map(e => <p class="error">{e}</p>)}

      {drafts.length > 0 && (
        <>
          <h3>Ingelezen, nog te controleren</h3>
          <table class="grid summary">
            <thead><tr><th>Bestand</th><th>Systeem</th><th class="n">Regels</th><th class="n">Te tellen</th><th class="n">N.v.t.</th><th class="n">Aangevuld</th><th class="n">Serienrs</th><th class="n">Meldingen</th><th /></tr></thead>
            <tbody>
              {drafts.map(d => {
                const s = summarize(d);
                const dup = stored.some(x => x.id === d.id);
                return (
                  <tr>
                    <td>{d.sourceFile}</td>
                    <td><b>#{d.systemNr || '?'}</b>{dup && <span class="tag warnbg" title="Er staat al een lijst van dit systeem opgeslagen">bestaat al</span>}</td>
                    <td class="n">{s.rows}</td><td class="n"><b>{s.active}</b></td><td class="n">{s.nvt}</td><td class="n">{s.nvtFilled}</td><td class="n">{s.serials}</td>
                    <td class="n">{s.warnings ? <span class="warn">{s.warnings}</span> : '0'}</td>
                    <td class="actions">
                      <button class="primary" onClick={() => onReview(d)}>Controleren</button>
                      <button onClick={() => setDrafts(x => x.filter(y => y !== d))}>Weggooien</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
