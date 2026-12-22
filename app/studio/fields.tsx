"use client";
import { useState } from "react";
import type { Body } from "../../supabase/functions/process-content-jobs/schema";
const empty: Body["sections"][number] = {
  heading: "60-Second Brief",
  label: "Unverified",
  text: "",
};
export function Fields({ initial }: { initial: Body | null }) {
  const [sections, update] = useState(initial?.sections || [empty]);
  const [matrix, setMatrix] = useState(initial?.matrix || []);
  const [refs, setRefs] = useState(initial?.refs || []);
  const [links, setLinks] = useState("");
  const [openSection, setOpenSection] = useState<number | null>(0);
  function removeReference(i: number) {
    if (!confirm("Remove this source and renumber citations?")) return;
    setRefs(refs.filter((_, j) => j !== i));
    update(
      sections.map((s) => ({
        ...s,
        text: s.text.replace(/\[(\d+)\]/g, (m, n) =>
          +n === i + 1
            ? "[source needed]"
            : +n > i + 1
              ? "[" + (+n - 1) + "]"
              : m,
        ),
      })),
    );
  }
  return (
    <>
      <input type="hidden" name="sections" value={JSON.stringify(sections)} />
      <input type="hidden" name="refs" value={JSON.stringify(refs)} />
      <input type="hidden" name="matrix" value={JSON.stringify(matrix)} />
      <h2>Story sections</h2>
      {sections.map((s, i) => (
        <fieldset key={i} className="editor-fieldset">
          <button type="button" className="editor-section-toggle" aria-expanded={openSection===i} onClick={()=>setOpenSection(openSection===i?null:i)}><strong>{s.heading || `Section ${i+1}`}</strong><span>{s.label}</span><span>{openSection===i?"Hide":"Edit section"}</span></button>
          {openSection === i && <div className="stack editor-section-edit">
          <label>
            Heading
            <input
              value={s.heading}
              onChange={(e) =>
                update(
                  sections.map((x, j) =>
                    i === j ? { ...x, heading: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label>
            Classification
            <select
              value={s.label}
              onChange={(e) =>
                update(
                  sections.map((x, j) =>
                    i === j
                      ? { ...x, label: e.target.value as typeof s.label }
                      : x,
                  ),
                )
              }
            >
              {["Fact", "Company claim", "Opinion", "Unverified"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Text · Cite sources with [1], [2]…
            <textarea
              rows={7}
              required
              value={s.text}
              onChange={(e) =>
                update(
                  sections.map((x, j) =>
                    i === j ? { ...x, text: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <div className="row">
            {i > 0 && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const next = [...sections];
                  next.splice(i, 1);
                  next.splice(i - 1, 0, s);
                  update(next);
                }}
              >
                Move up
              </button>
            )}
            {sections.length > 1 && (
              <button
                type="button"
                className="btn"
                onClick={() => update(sections.filter((_, j) => i !== j))}
              >
                Remove section
              </button>
            )}
          </div>
          </div>}
        </fieldset>
      ))}
      <button
        className="btn"
        type="button"
        onClick={() => update([...sections, { ...empty, heading: "" }])}
      >
        + Add section
      </button>
      <h2>Competitive comparison</h2>
      {matrix.map((row, i) => (
        <div key={i} className="row">
          {row.map((v, j) => (
            <input
              key={j}
              aria-label={"Row " + (i + 1) + " column " + (j + 1)}
              placeholder={i === 0 ? "Header" : "Value"}
              value={v}
              onChange={(e) =>
                setMatrix(
                  matrix.map((r, k) =>
                    i === k
                      ? r.map((x, l) => (l === j ? e.target.value : x))
                      : r,
                  ),
                )
              }
            />
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => setMatrix(matrix.filter((_, k) => k !== i))}
          >
            Remove row
          </button>
        </div>
      ))}
      <div className="row wraprow">
        <button
          type="button"
          className="btn"
          onClick={() =>
            setMatrix([...matrix, Array(matrix[0]?.length || 3).fill("")])
          }
        >
          + Add row
        </button>
        {matrix.length > 0 && (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setMatrix(matrix.map((r) => [...r, ""]))}
            >
              + Column
            </button>
            <button
              type="button"
              className="btn"
              disabled={matrix[0].length <= 1}
              onClick={() => setMatrix(matrix.map((r) => r.slice(0, -1)))}
            >
              Remove last column
            </button>
          </>
        )}
      </div>
      <h2>References</h2>
      {refs.map((r, i) => (
        <fieldset key={i} className="editor-fieldset">
          <div className="editor-section-toggle"><strong>Source {i + 1}: {r.title || "Untitled"}</strong><span>Reference</span></div>
          <div className="stack editor-section-edit">
          <label>
            [{i + 1}] Title
            <input
              required
              value={r.title}
              onChange={(e) =>
                setRefs(
                  refs.map((x, j) =>
                    i === j ? { ...x, title: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label>
            URL
            <input
              required
              type="url"
              value={r.url}
              onChange={(e) =>
                setRefs(
                  refs.map((x, j) =>
                    i === j ? { ...x, url: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <button
            className="btn"
            type="button"
            onClick={() => removeReference(i)}
          >
            Remove reference
          </button>
          </div>
        </fieldset>
      ))}
      <button
        className="btn"
        type="button"
        onClick={() => setRefs([...refs, { title: "", url: "", verification_state: "unreviewed", claim_ids: [] }])}
      >
        + Add source
      </button>
      <details>
        <summary>Paste source links</summary>
        <textarea value={links} onChange={(e) => setLinks(e.target.value)} />
        <button
          type="button"
          className="btn"
          onClick={() => {
            setRefs([
              ...refs,
              ...Array.from(links.matchAll(/https?:\/\/[^\s]+/g), (m) => ({
                url: m[0],
                title: m[0],
                verification_state: "unreviewed" as const,
                claim_ids: [] as string[],
              })),
            ]);
            setLinks("");
          }}
        >
          Import links
        </button>
      </details>
    </>
  );
}
