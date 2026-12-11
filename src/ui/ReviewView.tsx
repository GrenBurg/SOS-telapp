import { useMemo, useState } from 'preact/hooks';
import type { ListRow, SystemList } from '../model/types';
import { PROFILES, summarize } from '../parser';
import { applyNesting } from '../parser/nesting';
import { normDoor, normText } from '../parser/normalize';

type Filter = 'alle' | 'actief' | 'nvt' | 'meldingen' | 'serie' | 'correcties' | 'bewerkt';
type Mode = 'tabel' | 'locatie';
type Field = 'artnr' | 'desc' | 'sap' | 'qty' | 'serial' | 'tag' | 'door' | 'remark';

const KIND_LABEL: Record<string, string> = { kit: 'KIT', case: 'KOFFER', bag: 'TAS', root: 'SPARE-KIT' };

interface Props {
  initial: SystemList;
  draft: boolean;
  onSave(l: SystemList, oldId: string): void;
  onCancel(): void;
}

export function ReviewView({ initial, draft, onSave, onCancel }: Props) {
  const [list, setList] = useState<SystemList>(initial);
  const [filter, setFilter] = useState<Filter>('alle');
  const [mode, setMode] = useState<Mode>('tabel');
  const [q, setQ] = useState('');
  const [dirty, setDirty] = useState(draft);
  const profile = PROFILES.find(p => p.id === list.profileId) ?? PROFILES[0];

  /** Wijziging doorvoeren; bij label/deur/ouder de nesting opnieuw bepalen. */
  const update = (fn: (l: SystemList) => void, renest = false) => {
    const next = structuredClone(list);
    fn(next);
    if (renest) applyNesting(next, profile);
    setList(next);
    setDirty(true);
  };

  const byId = useMemo(() => new Map(list.rows.map(r => [r.id, r])), [list]);
  const depth = (r: ListRow) => { let d = 0, c = r; while (c.parentId && d < 10) { const p = byId.get(c.parentId); if (!p) break; c = p; d++; } return d; };
  const containers = useMemo(() => list.rows.filter(r => r.kind !== 'item' && !r.nvt), [list]);
  const s = summarize(list);

  const match = (r: ListRow) => {
    if (filter === 'actief' && r.nvt) return false;
    if (filter === 'nvt' && !r.nvt) return false;
    if (filter === 'meldingen' && !r.warnings.length) return false;
    if (filter === 'serie' && !(r.serial && !r.nvt)) return false;
    if (filter === 'correcties' && !r.corrections.length) return false;
    if (filter === 'bewerkt' && !r.edited && !r.manualParent) return false;
    if (q) {
      const t = q.toLowerCase();
      if (![r.artnr, r.desc, r.serial, r.sap, r.location].some(v => v.toLowerCase().includes(t))) return false;
    }
    return true;
  };
  const rows = list.rows.filter(match);

  const groups = useMemo(() => {
    const m = new Map<string, ListRow[]>();
    for (const r of rows) { if (!m.has(r.location)) m.set(r.location, []); m.get(r.location)!.push(r); }
    return [...m].sort((a, b) => a[0].localeCompare(b[0], 'nl', { numeric: true }));
  }, [rows]);

  const setField = (r: ListRow, f: Field, v: string) => update(l => {
    const row = l.rows[r.idx];
    v = normText(v);
    if (f === 'qty') {
      const n = parseInt(v, 10);
      row.qty = isNaN(n) ? 0 : n;
      if (row.qty === 0) { row.nvt = true; row.nvtReason = 'manual'; }
    } else if (f === 'door') row.door = v ? normDoor(/^\d+$/.test(v) ? `Door ${v}` : v) || v : '';
    else row[f] = v;
    row.edited = true;
  }, f === 'tag' || f === 'door');

  const Cell = ({ r, f, cls = '' }: { r: ListRow; f: Field; cls?: string }) => {
    const [editing, setEditing] = useState(false);
    const val = f === 'qty' ? String(r.qty) : r[f];
    if (editing) {
      return (
        <td class={`edit ${cls}`}>
          <input
            autoFocus
            value={val}
            onBlur={e => { setEditing(false); const v = (e.target as HTMLInputElement).value; if (v !== val) setField(r, f, v); }}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(false); }}
          />
        </td>
      );
    }
    return <td class={cls} onClick={() => setEditing(true)} title="Klik om te wijzigen">{f === 'qty' ? r.qty : val}</td>;
  };

  const Row = ({ r, indentBase = 0 }: { r: ListRow; indentBase?: number }) => {
    const d = Math.max(0, depth(r) - indentBase);
    return (
      <tr class={`${r.nvt ? 'nvt' : ''} k-${r.kind} ${r.warnings.length ? 'haswarn' : ''}`}>
        <td class="n muted">{r.idx + 1}</td>
        <td class="muted small blk" title={r.block}>{r.block}</td>
        <Cell r={r} f="artnr" cls="mono" />
        <td class="desc" style={{ paddingLeft: `${6 + d * 18}px` }} onClick={() => {}}>
          {KIND_LABEL[r.kind] && <span class={`kind ${r.kind}`}>{KIND_LABEL[r.kind]}</span>}
          <EditableText value={r.desc} onChange={v => setField(r, 'desc', v)} />
        </td>
        <Cell r={r} f="sap" cls="mono small" />
        <Cell r={r} f="qty" cls="n" />
        <Cell r={r} f="serial" cls="mono" />
        <Cell r={r} f="tag" />
        <Cell r={r} f="door" />
        <td class="small">
          <select
            value={r.parentId ?? ''}
            class={r.manualParent ? 'manual' : ''}
            onChange={e => update(l => { const row = l.rows[r.idx]; row.parentId = (e.target as HTMLSelectElement).value || undefined; row.manualParent = true; }, true)}
          >
            <option value="">(hoofdniveau)</option>
            {containers.filter(c => c.id !== r.id).map(c => <option value={c.id}>{c.idx + 1}. {c.artnr} {c.desc.slice(0, 28)}</option>)}
          </select>
        </td>
        <td class="small loc" title={r.location}>{r.location}</td>
        <td class="c">
          <input type="checkbox" checked={r.nvt} title="Niet van toepassing voor dit systeem"
            onChange={() => update(l => { const row = l.rows[r.idx]; row.nvt = !row.nvt; row.nvtReason = row.nvt ? 'manual' : undefined; row.edited = true; })} />
        </td>
        <td class="notes small">
          {r.filledFrom && <span class="tag info" title="Regel is in deze lijst leeg (doorgestreept); inhoud overgenomen uit een andere lijst">uit #{r.filledFrom}</span>}
          {r.corrections.map(c => <span class="tag corr" title={c}>{c.includes('dito') ? 'dito' : 'correctie'}</span>)}
          {r.warnings.map(w => <span class="tag warnbg" title={w}>⚠ {w}</span>)}
          {r.manualParent && <span class="tag info">ouder handmatig</span>}
        </td>
      </tr>
    );
  };

  const head = (
    <thead>
      <tr>
        <th class="n">#</th><th class="blk">Blok</th><th>Artikelnr</th><th>Omschrijving</th><th>SAP</th><th class="n">Aantal</th>
        <th>Serienr</th><th>Label</th><th>Deur</th><th>Zit in</th><th>Locatie</th><th class="c">N.v.t.</th><th>Opmerkingen</th>
      </tr>
    </thead>
  );

  const FilterBtn = ({ f, label, n }: { f: Filter; label: string; n?: number }) => (
    <button class={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{label}{n !== undefined && <span class="cnt">{n}</span>}</button>
  );

  return (
    <section class="review">
      <div class="bar">
        <h2>Controle {draft ? '(nieuw ingelezen)' : ''}</h2>
        <span class="grow" />
        <button onClick={() => { if (!dirty || confirm('Wijzigingen niet opslaan?')) onCancel(); }}>Annuleren</button>
        <button class="primary" onClick={() => onSave(list, initial.id)} disabled={!list.systemNr}>Opslaan</button>
      </div>

      <div class="meta">
        <label>Systeem <input class="w4" value={list.systemNr} onInput={e => update(l => { const v = (e.target as HTMLInputElement).value.trim(); l.systemNr = v.padStart(2, '0'); l.id = `sys-${l.systemNr}`; })} /></label>
        <label>Omschrijving <input class="w20" value={list.title} onChange={e => update(l => { l.title = (e.target as HTMLInputElement).value; })} /></label>
        <label>Equipment <input class="w8" value={list.equipment} onChange={e => update(l => { l.equipment = (e.target as HTMLInputElement).value; })} /></label>
        <label>Datum lijst <input class="w6" value={list.datum} onChange={e => update(l => { l.datum = (e.target as HTMLInputElement).value; })} /></label>
        <span class="muted small">Bron: {list.sourceFile} · sjabloon {profile.name}</span>
      </div>

      <div class="stats">
        <div><b>{s.rows}</b><span>regels</span></div>
        <div><b>{s.active}</b><span>te tellen</span></div>
        <div><b>{s.nvt}</b><span>n.v.t.</span></div>
        <div><b>{s.nvtFilled}</b><span>n.v.t. aangevuld</span></div>
        <div><b>{s.serials}</b><span>serienummers</span></div>
        <div><b>{s.kits}/{s.bags}/{s.cases}</b><span>kits/tassen/koffers</span></div>
        <div><b>{s.locations}</b><span>locaties</span></div>
        <div class={s.warnings ? 'warn' : ''}><b>{s.warnings}</b><span>meldingen</span></div>
      </div>

      {list.warnings.length > 0 && (
        <ul class="listwarn">{list.warnings.map(w => <li>⚠ {w}</li>)}</ul>
      )}

      <div class="bar filters">
        <FilterBtn f="alle" label="Alles" n={s.rows} />
        <FilterBtn f="actief" label="Te tellen" n={s.active} />
        <FilterBtn f="nvt" label="N.v.t." n={s.nvt} />
        <FilterBtn f="serie" label="Met serienummer" n={s.serials} />
        <FilterBtn f="meldingen" label="Meldingen" n={list.rows.filter(r => r.warnings.length).length} />
        <FilterBtn f="correcties" label="Correcties" n={s.corrections} />
        <FilterBtn f="bewerkt" label="Handmatig gewijzigd" n={list.rows.filter(r => r.edited || r.manualParent).length} />
        <span class="grow" />
        <input type="search" placeholder="Zoek artikelnr, omschrijving, serienr…" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
        <div class="seg">
          <button class={mode === 'tabel' ? 'on' : ''} onClick={() => setMode('tabel')}>Lijstvolgorde</button>
          <button class={mode === 'locatie' ? 'on' : ''} onClick={() => setMode('locatie')}>Per locatie</button>
        </div>
      </div>

      <p class="hint">Klik op een cel om te wijzigen. Wijzigt u Label of Deur, dan wordt de nesting opnieuw bepaald. "Zit in" kiest u handmatig; die keuze blijft staan.</p>

      {mode === 'tabel' ? (
        <table class="grid rows">{head}<tbody>{rows.map(r => <Row key={r.id} r={r} />)}</tbody></table>
      ) : (
        groups.map(([loc, rs]) => {
          const active = rs.filter(r => !r.nvt).length;
          const base = Math.min(...rs.map(depth));
          return (
            <details open class="group" key={loc}>
              <summary><b>{loc}</b> <span class="muted">{active} te tellen{rs.length > active ? `, ${rs.length - active} n.v.t.` : ''}</span></summary>
              <table class="grid rows">{head}<tbody>{rs.map(r => <Row key={r.id} r={r} indentBase={base} />)}</tbody></table>
            </details>
          );
        })
      )}
      {!rows.length && <p class="muted">Geen regels voor dit filter.</p>}
    </section>
  );
}

function EditableText({ value, onChange }: { value: string; onChange(v: string): void }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <input
        class="inline"
        autoFocus
        value={value}
        onBlur={e => { setEditing(false); const v = (e.target as HTMLInputElement).value; if (v !== value) onChange(v); }}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(false); }}
      />
    );
  }
  return <span class="txt" onClick={() => setEditing(true)} title="Klik om te wijzigen">{value || <i class="muted">(leeg)</i>}</span>;
}
