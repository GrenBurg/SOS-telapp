import { useEffect, useState } from 'preact/hooks';
import type { Correction } from '../parser';
import { getCorrections, putCorrections } from '../db';

/** Lokale correctieregels: bekende fouten in het sjabloon, toegepast bij elke import. */
export function CorrectionsEditor({ onChange }: { onChange?(c: Correction[]): void }) {
  const [rows, setRows] = useState<Correction[]>([]);
  useEffect(() => { getCorrections().then(c => { setRows(c); onChange?.(c); }); }, []);
  const save = async (next: Correction[]) => { setRows(next); await putCorrections(next); onChange?.(next); };
  const set = (i: number, k: keyof Correction, v: string) => save(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const inp = (i: number, k: keyof Correction, ph: string, cls = 'w8') => (
    <input class={cls} placeholder={ph} value={(rows[i][k] as string) ?? ''} onChange={e => set(i, k, (e.target as HTMLInputElement).value)} />
  );
  return (
    <details class="corr-editor">
      <summary>Correctieregels ({rows.length}) <span class="muted small">— bekende fouten in het sjabloon, alleen op deze laptop opgeslagen</span></summary>
      <table class="grid">
        <thead><tr><th>Artikelnr op de lijst</th><th>Omschrijving bevat</th><th>Wordt artikelnr</th><th>Notitie</th><th /></tr></thead>
        <tbody>
          {rows.map((_, i) => (
            <tr>
              <td>{inp(i, 'whenArtnr', 'bijv. 1234567')}</td>
              <td>{inp(i, 'whenDescContains', '(optioneel)', 'w12')}</td>
              <td>{inp(i, 'setArtnr', 'juiste nummer')}</td>
              <td>{inp(i, 'note', 'waarom', 'w20')}</td>
              <td><button class="danger" onClick={() => save(rows.filter((__, j) => j !== i))}>Verwijderen</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={() => save([...rows, { whenArtnr: '', setArtnr: '', note: '' }])}>Regel toevoegen</button>
      <span class="muted small"> Geldt voor nieuwe imports. Al opgeslagen lijsten: opnieuw importeren.</span>
    </details>
  );
}
