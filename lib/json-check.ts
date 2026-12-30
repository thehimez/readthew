// Reads JSON and explains the first mistake in plain words, with its line.
// Browsers word these errors differently and often leave out the line.
export type Problem = { line: number; message: string };
type Path = (string | number)[];
export type Checked =
  | { ok: true; value: unknown; lineOf: (path: Path) => number }
  | { ok: false; problem: Problem };

class Mistake extends Error {
  constructor(public at: number, message: string) { super(message); }
}
export function checkJson(text: string): Checked {
  const lineAt = (at: number) => text.slice(0, at).split("\n").length;
  const places = new Map<string, number>();
  let i = 0;
  const space = () => { while (/[ \t\r\n]/.test(text[i] || "")) i++; };
  const early = (open: number) => new Mistake(open, `This ${text[open]} is never closed. Add the missing ${text[open] === "{" ? "}" : "]"}.`);
  function string() {
    const start = i++;
    while (text[i] !== '"') {
      if (i >= text.length || text[i] === "\n") throw new Mistake(start, 'This text has no closing quote ("). Text must also stay on one line.');
      if (text[i] === "\\") {
        if (!/^\\(["\\/bfnrt]|u[\da-fA-F]{4})/.test(text.slice(i, i + 6))) throw new Mistake(i, "There is a \\ that isn't allowed here. To write a backslash, use \\\\.");
        i++;
      } else if (text[i] < " ") throw new Mistake(i, "There is a tab or hidden character inside this text. Replace it with a space.");
      i++;
    }
    return JSON.parse(text.slice(start, ++i)) as string;
  }
  function next(end: number, open: number, close: string) {
    space();
    if (i >= text.length) throw early(open);
    if (text[i] === close) return false;
    if (text[i] === ",") {
      const comma = i++;
      space();
      if (text[i] === close) throw new Mistake(comma, `Remove the extra comma before the ${close}.`);
      if (text[i] === ",") throw new Mistake(i, "There are two commas in a row. Remove one.");
      return true;
    }
    if (text[i] === "}" || text[i] === "]") throw new Mistake(i, `Found ${text[i]} but expected ${close}, which closes the ${text[open]} on line ${lineAt(open)}.`);
    if (lineAt(end) === lineAt(i) && text[end - 1] === '"') throw new Mistake(end, 'A comma is missing here, or there is a quote mark inside the text. Write quotes inside text as \\".');
    throw new Mistake(end, "Add a comma at the end of this line.");
  }
  function value(path: Path): void {
    space();
    places.set(JSON.stringify(path), i);
    const c = text[i];
    if (c === undefined) throw new Mistake(Math.max(0, text.trimEnd().length - 1), "The code ends too early. Something is missing after this.");
    if (c === '"') return void string();
    if (c === "{" || c === "[") {
      const open = i++, list = c === "[", close = list ? "]" : "}", names = new Set<string>();
      space();
      if (text[i] === close) return void i++;
      let n = 0;
      do {
        space();
        if (i >= text.length) throw early(open);
        let key: string | number = n++;
        const at = i;
        if (!list) {
          if (text[i] !== '"') throw new Mistake(i, /[“”'‘’]/.test(text[i]) ? 'Use straight double quotes (").' : 'A name in double quotes is expected here, like "title".');
          key = string();
          if (names.has(key)) throw new Mistake(at, `"${key}" appears twice in the same group. Remove one.`);
          names.add(key);
          space();
          if (text[i] !== ":") throw new Mistake(at, `Add a colon (:) after "${key}".`);
          i++;
        }
        value([...path, key]);
        if (!list) places.set(JSON.stringify([...path, key]), at);
      } while (next(i, open, close));
      return void i++;
    }
    const word = /^(true|false|null|-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?)(?![\w.])/.exec(text.slice(i, i + 60));
    if (word) return void (i += word[0].length);
    if (/[“”'‘’]/.test(c)) throw new Mistake(i, 'Use straight double quotes (").');
    if (c === "," || c === "}" || c === "]") throw new Mistake(i, `A value is missing before this ${c}.`);
    throw new Mistake(i, 'This value isn\'t valid. Put text inside double quotes (").');
  }
  try {
    if (!text.trim()) throw new Mistake(0, "The code is empty.");
    value([]);
    space();
    if (i < text.length) throw new Mistake(i, "There is extra code after the end. Check for an extra } or ].");
    return {
      ok: true,
      value: JSON.parse(text),
      lineOf(path) {
        for (let n = path.length; n >= 0; n--) {
          const at = places.get(JSON.stringify(path.slice(0, n)));
          if (at !== undefined) return lineAt(at);
        }
        return 1;
      },
    };
  } catch (e) {
    return { ok: false, problem: e instanceof Mistake ? { line: lineAt(e.at), message: e.message } : { line: 1, message: "This isn't valid JSON." } };
  }
}
