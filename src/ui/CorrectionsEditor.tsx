import { useEffect, useRef, useState } from 'preact/hooks';
import type { Correction } from '../parser';
import { getCorrections, putCorrections } from '../db';

/** Lokale correctieregels: bekende fouten in het sjabloon, toegepast bij elke import. */
export function CorrectionsEditor({ onChange }: { onChange?(c: Correction[]): void }) {
  const [rows, setRows] = useState<Correction[]>([]);
  const loaded = useRef(false);
  useEffect(() => { getCorrections().then(c => { setRows(c); loaded.current = true; }); }, []);
  // Elke wijziging direct bewaren en doorgeven (na het eerste laden).
  useEffect(() => { onChange?.(rows); if (loaded.current) putCorrections(rows); }, [rows]);

  const set = (i: number, k: keyof Correction, v: string) =>
    setRows(prev => prev.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const inp = (i: number, k: keyof Correction, ph: string, cls = 'w8') => (
    <input class={cls} placeholder={ph} value={(rows[i][k] as string) ?? ''} onInput={e => set(i, k, (e.target as HTMLInputElement).value)} />
  );
  const active = rows.filter(r => r.whenArtnr.trim()).length;
  return (
    <details class="corr-editor">
      <summary>Correctieregels ({active}) <span class="muted small">— bekende fouten in het sjabloon, alleen op deze laptop opgeslagen</span></summary>
      <table class="grid">
        <thead><tr><th>Artikelnr op de lijst</th><th>Omschrijving bevat</th><th>Wordt artikelnr</th><th>Notitie</th><th /></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr>
              <td>{inp(i, 'whenArtnr', 'verplicht')}{!r.whenArtnr.trim() && <div class="warn small">Vul het artikelnummer in, anders doet de regel niets</div>}</td>
              <td>{inp(i, 'whenDescContains', '(optioneel)', 'w12')}</td>
              <td>{inp(i, 'setArtnr', 'juiste nummer')}</td>
              <td>{inp(i, 'note', 'waarom', 'w20')}</td>
              <td><button class="danger" onClick={() => setRows(prev => prev.filter((_, j) => j !== i))}>Verwijderen</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={() => setRows(prev => [...prev, { whenArtnr: '', setArtnr: '', note: '' }])}>Regel toevoegen</button>
      <span class="muted small"> Wordt meteen bewaard. Geldt voor nieuwe imports; al ingelezen lijsten opnieuw importeren.</span>
    </details>
  );
}
