// One search rule for the whole app: case, spaces and punctuation do not matter, and the typed words can come
// in any order. "2.5a 123" finds "2.5 A 123", "smps12v" finds "SMPS 12V", "patel 98" finds Patel with phone 98...

/** Lowercase without spaces or punctuation: "SMPS 12V-2A" -> "smps12v2a". */
export const squash = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[\s.\-_/\\,()'"`:;#&+*|]+/g, '');

const words = (q: string) => q.split(/\s+/).map(squash).filter(Boolean);

/** True when every typed word is somewhere in the text. An empty search matches everything. */
export function matches(text: string, query: string): boolean {
  const w = words(query);
  if (!w.length) return true;
  const t = squash(text);
  return w.every((x) => t.includes(x));
}

/**
 * Rows that match, best first: a field equal to the search, then a field starting with it, then the rest
 * (original order kept within each group). `fields` gives the searchable texts of a row, main one first.
 */
export function search<T>(rows: T[], query: string, fields: (r: T) => (string | null | undefined)[]): T[] {
  const q = squash(query);
  if (!q) return rows;
  const scored: { r: T; score: number; i: number }[] = [];
  rows.forEach((r, i) => {
    const texts = fields(r).filter((x): x is string => !!x);
    if (!matches(texts.join(' '), query)) return;
    const sq = texts.map(squash);
    const score = sq.some((t) => t === q) ? 0 : sq.some((t) => t.startsWith(q)) ? 1 : sq.some((t) => t.includes(q)) ? 2 : 3;
    scored.push({ r, score, i });
  });
  return scored.sort((a, b) => a.score - b.score || a.i - b.i).map((x) => x.r);
}
