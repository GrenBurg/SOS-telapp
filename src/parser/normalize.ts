// Tekstnormalisatie voor vergelijken en weergeven.

/** Alle soorten koppeltekens/streepjes naar '-', spaties samenvoegen. */
export function normText(s: string): string {
  return s
    .replace(/[‐‑‒–—−­]/g, '-')
    .replace(/[   ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sleutel voor partnummers: hoofdletters, zonder spaties. */
export function partKey(s: string): string {
  return normText(s).toUpperCase().replace(/\s+/g, '');
}

/** Sleutel voor serienummers. */
export function serialKey(s: string): string {
  return normText(s).toUpperCase().replace(/[\s]/g, '');
}

/** "Door12" / "Door 12" / "door 1" -> "Door 12" / "Door 1". */
export function normDoor(s: string): string {
  const m = /door\s*(\d+)/i.exec(s);
  return m ? `Door ${m[1]}` : '';
}

/** Lijkt dit op een echt artikelnummer (en niet op "Airbus Nr ?")? */
export function looksLikePartNumber(s: string): boolean {
  const t = normText(s);
  if (!t || t === '/') return false;
  if (/\?/.test(t)) return false;
  return /\d/.test(t) && !/\s{1}\S+\s/.test(t);
}
