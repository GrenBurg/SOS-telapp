import { useEffect, useState } from 'preact/hooks';
import type { SystemList } from './model/types';
import { deleteList, getLists, putList } from './db';
import { finalizeLists } from './parser';
import { ListsView } from './ui/ListsView';
import { ImportView } from './ui/ImportView';
import { ReviewView } from './ui/ReviewView';

type View = { name: 'lists' } | { name: 'import' } | { name: 'review'; list: SystemList; draft: boolean };

export const clone = <T,>(x: T): T => structuredClone(x);

export function App() {
  const [view, setView] = useState<View>({ name: 'lists' });
  const [stored, setStored] = useState<SystemList[]>([]);
  const [drafts, setDrafts] = useState<SystemList[]>([]);
  const [msg, setMsg] = useState('');

  const reload = async () => setStored(await getLists());
  useEffect(() => { reload(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [view]);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(''), 4000); return () => clearTimeout(t); } }, [msg]);

  const save = async (l: SystemList, draft: boolean, oldId?: string) => {
    const exists = stored.find(s => s.id === l.id);
    if (exists && (draft || oldId !== l.id) && !confirm(`Systeem ${l.systemNr} staat al opgeslagen. Vervangen door deze lijst?`)) return false;
    if (oldId && oldId !== l.id) await deleteList(oldId);
    await putList(l);
    if (draft) setDrafts(d => d.filter(x => x !== l && x.id !== (oldId ?? l.id)));
    await reload();
    setMsg(`Systeem ${l.systemNr} opgeslagen.`);
    return true;
  };

  const refill = async () => {
    const all = await getLists();
    finalizeLists(all, all);
    for (const l of all) await putList(l);
    await reload();
    setMsg('N.v.t.-regels opnieuw aangevuld voor alle opgeslagen lijsten.');
  };

  const tab = (name: 'lists' | 'import', label: string) => (
    <button class={`tab ${view.name === name ? 'on' : ''}`} onClick={() => setView({ name } as View)}>{label}</button>
  );

  return (
    <div class="app">
      <header class="top">
        <div class="brand">SOS-telapp <span class="sub">RCT 4.0 m tellen</span></div>
        <nav>
          {tab('lists', `Lijsten (${stored.length})`)}
          {tab('import', drafts.length ? `Importeren (${drafts.length} te controleren)` : 'Importeren')}
          {view.name === 'review' && <button class="tab on">Controle #{view.list.systemNr}</button>}
          <a class="tab" href="webrtc-test.html">Koppeltest</a>
        </nav>
      </header>
      {msg && <div class="toast" role="status">{msg}</div>}
      <main>
        {view.name === 'lists' && (
          <ListsView
            lists={stored}
            onOpen={l => setView({ name: 'review', list: clone(l), draft: false })}
            onDelete={async l => { if (confirm(`Lijst van systeem ${l.systemNr} verwijderen?`)) { await deleteList(l.id); await reload(); } }}
            onRefill={refill}
            onImport={() => setView({ name: 'import' })}
          />
        )}
        {view.name === 'import' && (
          <ImportView
            stored={stored}
            drafts={drafts}
            setDrafts={setDrafts}
            onReview={l => setView({ name: 'review', list: clone(l), draft: true })}
          />
        )}
        {view.name === 'review' && (
          <ReviewView
            key={view.list.id + String(view.draft)}
            initial={view.list}
            draft={view.draft}
            onCancel={() => setView({ name: view.draft ? 'import' : 'lists' } as View)}
            onSave={async (l, oldId) => {
              const original = view.draft ? drafts.find(d => d.id === oldId) : undefined;
              if (await save(l, view.draft, oldId)) {
                if (original) setDrafts(d => d.filter(x => x !== original));
                setView({ name: view.draft && drafts.length > 1 ? 'import' : 'lists' } as View);
              }
            }}
          />
        )}
      </main>
    </div>
  );
}
