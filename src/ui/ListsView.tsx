import type { SystemList } from '../model/types';
import { summarize } from '../parser';

interface Props {
  lists: SystemList[];
  onOpen(l: SystemList): void;
  onDelete(l: SystemList): void;
  onRefill(): void;
  onImport(): void;
}

export function ListsView({ lists, onOpen, onDelete, onRefill, onImport }: Props) {
  if (!lists.length) {
    return (
      <section class="empty">
        <h2>Nog geen tellijsten</h2>
        <p>Importeer de PDF-tellijsten van de systemen. De bestanden en gegevens blijven op deze laptop.</p>
        <button class="primary" onClick={onImport}>Tellijsten importeren</button>
      </section>
    );
  }
  return (
    <section>
      <div class="bar">
        <h2>Opgeslagen tellijsten</h2>
        <span class="grow" />
        <button onClick={onRefill} title="Lege n.v.t.-regels opnieuw invullen met de inhoud uit de andere opgeslagen lijsten">N.v.t.-regels opnieuw aanvullen</button>
        <button class="primary" onClick={onImport}>Importeren</button>
      </div>
      <table class="grid summary">
        <thead>
          <tr>
            <th>Systeem</th><th>Omschrijving</th><th>Equipment</th><th>Datum lijst</th>
            <th class="n">Regels</th><th class="n">Te tellen</th><th class="n">N.v.t.</th><th class="n">Waarvan aangevuld</th>
            <th class="n">Serienrs</th><th class="n">Kits</th><th class="n">Tassen</th><th class="n">Koffers</th><th class="n">Locaties</th><th class="n">Meldingen</th><th />
          </tr>
        </thead>
        <tbody>
          {lists.map(l => {
            const s = summarize(l);
            return (
              <tr key={l.id}>
                <td><b>#{l.systemNr}</b></td><td>{l.title}</td><td>{l.equipment}</td><td>{l.datum}</td>
                <td class="n">{s.rows}</td><td class="n"><b>{s.active}</b></td><td class="n">{s.nvt}</td><td class="n">{s.nvtFilled}</td>
                <td class="n">{s.serials}</td><td class="n">{s.kits}</td><td class="n">{s.bags}</td><td class="n">{s.cases}</td><td class="n">{s.locations}</td>
                <td class="n">{s.warnings ? <span class="warn">{s.warnings}</span> : '0'}</td>
                <td class="actions">
                  <button onClick={() => onOpen(l)}>Controleren</button>
                  <button class="danger" onClick={() => onDelete(l)}>Verwijderen</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
