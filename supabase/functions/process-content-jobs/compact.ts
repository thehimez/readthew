const heading = /^# ([^\n\r]+)\s*$/gm;

export function sections(raw: string) {
  const normalized = raw.replace(/\r\n?/g, "\n");
  const matches = [...normalized.matchAll(heading)];
  return matches.map((m, i) => ({
    name: m[1].trim(),
    text: normalized
      .slice(m.index! + m[0].length, matches[i + 1]?.index ?? normalized.length)
      .trim(),
  }));
}

export function gapLines(raw: string) {
  const section = sections(raw).find((x) => x.name === "Market Gaps")?.text;
  if (!section || /^no market gaps/i.test(section)) return [];
  const lines = section
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const bullets = lines.filter((line) => /^[-*] (?:\*\*)?\S/.test(line));
  return (bullets.length ? bullets : lines).map((line) =>
    line.replace(/^[-*] /, "").trim(),
  );
}

export function compactResearch(raw: string, max = 14500) {
  if (raw.length <= max) return raw;
  const parts = sections(raw);
  const weights: Record<string, number> = {
    "Recommended Story Format": 130,
    Title: 240,
    "Short Description": 650,
    Companies: 700,
    "60-Second Brief": 1400,
    "Detailed Analysis": 2500,
    "Competitive Comparison": 1600,
    "Competitive Advantages and Moats": 1500,
    "Weaknesses and Customer Problems": 1500,
    "Future Potential": 1000,
    "W Perspective": 1100,
    References: 1800,
    "Verification Required": 900,
  };
  const reduced = parts
    .filter((p) => p.name !== "Market Gaps" && p.name !== "Gap References")
    .map((p) => {
      const limit = weights[p.name] ?? 400;
      const text =
        p.text.length > limit
          ? p.text.slice(0, limit).replace(/\s+\S*$/, "") +
            "\n[Further source detail retained for editor review]"
          : p.text;
      return "# " + p.name + "\n" + text;
    })
    .join("\n\n");
  return reduced.slice(0, max);
}
