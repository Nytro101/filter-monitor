export type Row = Record<string, string>;
/** Small CSV parser with quoted fields. First line is the header. */
export function parseCsv(text: string): Row[] {
  const lines: string[][] = [];
  let cur: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ",") { cur.push(cell); cell = ""; }
    else if (ch === "\n") { cur.push(cell); lines.push(cur); cur = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || cur.length) { cur.push(cell); lines.push(cur); }
  const [head, ...rows] = lines.filter((l) => l.some((c) => c.trim() !== ""));
  if (!head) return [];
  const h = head.map((x) => x.trim());
  return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? "").trim()])));
}
/** Numbers become numbers, empty becomes null, the rest stays text. */
export function typed(r: Row): Record<string, string | number | null> {
  const o: Record<string, string | number | null> = {};
  for (const [k, v] of Object.entries(r)) o[k] = v === "" ? null : Number.isNaN(Number(v)) ? v : Number(v);
  return o;
}
