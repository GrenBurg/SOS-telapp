// Lokale opslag (IndexedDB). Alles blijft op dit apparaat.
import { openDB, type IDBPDatabase } from 'idb';
import type { SystemList } from './model/types';
import type { Correction } from './parser/profile';

const DB_NAME = 'sos-telapp';
const DB_VERSION = 2;

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  dbp ??= openDB(DB_NAME, DB_VERSION, {
    upgrade(d) {
      if (!d.objectStoreNames.contains('lists')) d.createObjectStore('lists', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings');
    },
  });
  return dbp;
}

export async function getLists(): Promise<SystemList[]> {
  const all = (await (await db()).getAll('lists')) as SystemList[];
  return all.sort((a, b) => a.systemNr.localeCompare(b.systemNr, 'nl', { numeric: true }));
}
export async function getList(id: string) { return (await (await db()).get('lists', id)) as SystemList | undefined; }
export async function putList(l: SystemList) { await (await db()).put('lists', l); }
export async function deleteList(id: string) { await (await db()).delete('lists', id); }

/** Lokale correctieregels voor de import (bekende fouten in het sjabloon). */
export async function getCorrections(): Promise<Correction[]> { return ((await (await db()).get('settings', 'corrections')) as Correction[]) ?? []; }
export async function putCorrections(c: Correction[]) { await (await db()).put('settings', c, 'corrections'); }
