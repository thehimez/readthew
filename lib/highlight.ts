// The Studio "Highlight" button. In a post, ==words== are shown with a marker colour.
// Only strings that readers see as body text can be highlighted.
const lists = new Set(["cells", "items"]);
const fields = new Set(["text", "caption"]);
const itemFields = new Set(["text", "left", "right", "label"]);
type Piece = { from: number; to: number };

function bodyStrings(code: string): Piece[] {
  const found: Piece[] = [], stack: { list: boolean; key: string }[] = [];
  let key = "";
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === "{" || c === "[") { stack.push({ list: c === "[", key }); if (c === "{") key = ""; }
    else if (c === "}" || c === "]") key = stack.pop()?.key || "";
    else if (c === '"') {
      const from = i + 1;
      for (i++; i < code.length && code[i] !== '"'; i++) if (code[i] === "\\") i++;
      const top = stack.at(-1);
      if (!top?.list && /^\s*:/.test(code.slice(i + 1, i + 50))) key = code.slice(from, i);
      else if (top && stack.some((x) => x.key === "sections") && (top.list ? lists : top.key === "items" ? itemFields : top.key === "options" ? new Set() : fields).has(top.list ? top.key : key)) found.push({ from, to: i });
    }
  }
  return found;
}
export function toggleHighlight(code: string, start: number, end: number): { code: string; start: number; end: number } | null {
  const picks: Piece[] = [];
  for (const s of bodyStrings(code)) {
    let from = Math.max(s.from, start), to = Math.min(s.to, end);
    if (from >= to) continue;
    // Never cut through an escape, **bold**, ==highlight== or [1].
    for (const m of code.slice(s.from, s.to).matchAll(/\\u[\da-f]{4}|\\.|==.+?==|\*\*.+?\*\*|\[\d+\]/gi)) {
      const a = s.from + m.index, b = a + m[0].length;
      if (a < to && b > from && !(m[0].startsWith("**") && from >= a + 2 && to <= b - 2)) { from = Math.min(from, a); to = Math.max(to, b); }
    }
    while (from < to && /\s/.test(code[from])) from++;
    while (to > from && /\s/.test(code[to - 1])) to--;
    if (from < to) picks.push({ from, to });
  }
  if (!picks.length) return null;
  const remove = picks.every((p) => /==.+?==/.test(code.slice(p.from, p.to)));
  let result = code, last = 0;
  for (const p of [...picks].reverse()) {
    const plain = code.slice(p.from, p.to).replaceAll("==", ""), next = remove ? plain : `==${plain}==`;
    result = result.slice(0, p.from) + next + result.slice(p.to);
    last += next.length - (p.to - p.from);
  }
  return { code: result, start: picks[0].from, end: picks.at(-1)!.to + last };
}
