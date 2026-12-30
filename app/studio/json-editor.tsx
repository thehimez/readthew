"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowLeft, Code, ExternalLink, Eye, Highlighter } from "lucide-react";
import type { Company, Story } from "../../lib/content";
import { toggleHighlight } from "../../lib/highlight";
import type { Problem } from "../../lib/json-check";
import { readDocument, type StoryDocument } from "../../lib/story-document";
import { ArticleV2 } from "../article-v2";
import { PostPage } from "../post";
import { saveStory } from "./editor-actions";
import { useStudioFeedback } from "./studio-shell";

type Mode = Parameters<typeof saveStory>[0]["mode"];
const LINE = 21, PAD = 14;

function Preview({ story, publishedAt, companies }: { story: StoryDocument; publishedAt?: string; companies: Company[] }) {
  if (story.type === "post") {
    const { post, companies: domains = [], ...details } = story.doc;
    return <PostPage story={{ ...details, id: "preview", kind: "Perspective", domains, published_at: publishedAt } as Story} post={post} companies={companies} />;
  }
  const { sections, refs, matrix, article_v2, ...details } = story.doc;
  return <ArticleV2 story={{ ...details, id: "preview", published_at: publishedAt } as Story} body={{ sections, refs, matrix, article_v2 }} companies={companies.filter((c) => details.domains.includes(c.domain))} />;
}

export function JsonEditor({ id, status, base, initial, hasDraft, olderDraft, publicPath, publishedAt, companies, canPublish }: {
  id: string | null; status: string; base: string | null; initial: string; hasDraft: boolean; olderDraft: string | null;
  publicPath: string | null; publishedAt?: string; companies: Company[]; canPublish: boolean;
}) {
  const router = useRouter();
  const { notify } = useStudioFeedback();
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [failed, setFailed] = useState<{ text: string; problems: Problem[] } | null>(null);
  const [scroll, setScroll] = useState(0);
  const [busy, start] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);
  const deferred = useDeferredValue(text);
  const result = useMemo(() => readDocument(deferred), [deferred]);
  const problems = !result.ok ? result.problems : failed?.text === text ? failed.problems : [];
  const blocked = busy || !result.ok || deferred !== text;
  const lines = useMemo(() => text.split("\n").length, [text]);
  const marked = new Set(problems.map((x) => x.line));
  const live = status === "published" || status === "scheduled";
  const dirty = text !== saved;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function jump(line: number) {
    setPreview(false);
    requestAnimationFrame(() => {
      const box = area.current;
      if (!box) return;
      const from = text.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
      const end = text.indexOf("\n", from);
      box.focus();
      box.setSelectionRange(from, end < 0 ? text.length : end);
      box.scrollTop = Math.max(0, (line - 6) * LINE);
      box.scrollLeft = 0;
    });
  }
  function highlight() {
    const box = area.current;
    if (!box) return;
    const next = box.selectionStart < box.selectionEnd ? toggleHighlight(text, box.selectionStart, box.selectionEnd) : null;
    if (!next) return notify("Select some article text first, then press Highlight");
    const { scrollTop, scrollLeft } = box;
    box.focus();
    box.setSelectionRange(0, text.length);
    // execCommand keeps Cmd+Z working. Setting the text directly would clear the undo history.
    if (!document.execCommand("insertText", false, next.code)) setText(next.code);
    requestAnimationFrame(() => { box.setSelectionRange(next.start, next.end); box.scrollTop = scrollTop; box.scrollLeft = scrollLeft; });
  }
  function run(mode: Mode) {
    if (mode === "publish" && !window.confirm(live ? "Publish these changes? Readers will see them straight away." : "Publish this story? Everyone will be able to read it.")) return;
    if (mode === "unpublish" && !window.confirm("Take this story off the site? It will become a draft.")) return;
    if (mode === "discard" && !window.confirm("Remove the unpublished changes and go back to the live version?")) return;
    start(async () => {
      const answer = await saveStory({ id, base, text, mode }).catch(() => ({ ok: false as const, problems: [{ line: 0, message: "Could not reach the server. Your code is still here, so please try again." }] }));
      if (!answer.ok) return setFailed({ text, problems: answer.problems });
      setFailed(null);
      if (mode !== "unpublish") setSaved(text);
      notify(answer.message);
      if (mode === "discard") return window.location.reload();
      if (answer.id !== id) router.replace("/studio?tab=Editor&id=" + answer.id);
      else router.refresh();
    });
  }
  return (
    <div className="json-page">
      <header className="editor-toolbar json-toolbar">
        <Link className="btn sm" href="/studio?tab=Content" onClick={(e) => { if (dirty && !window.confirm("Leave without saving your changes?")) e.preventDefault(); }}><ArrowLeft size={15} /> Content</Link>
        <span className="pill">{status}</span>
        <strong className="editor-title-truncate">{result.ok ? result.story.doc.title : "Fix the code to continue"}</strong>
        <span className="json-state" role="status">{busy ? "Saving…" : dirty ? "Not saved" : hasDraft ? "Saved, not live yet" : ""}</span>
        {publicPath && status === "published" && <a className="btn sm" href={publicPath} target="_blank" rel="noopener">View live <ExternalLink size={14} /></a>}
        {!preview && result.ok && result.story.type === "post" && <button type="button" className="btn sm json-highlight" title="Select text, then press this. Press again to remove it." onMouseDown={(e) => e.preventDefault()} onClick={highlight}><Highlighter size={15} /> Highlight</button>}
        <button type="button" className="btn sm" disabled={!preview && !result.ok} onClick={() => setPreview(!preview)}>{preview ? <><Code size={15} /> Back to code</> : <><Eye size={15} /> Preview</>}</button>
        <button type="button" className="btn sm" disabled={blocked || (!dirty && !!id)} onClick={() => run("save")}>Save draft</button>
        {canPublish
          ? <button type="button" className="btn sm accent" disabled={blocked || (live && !dirty && !hasDraft)} onClick={() => run("publish")}>{live ? "Publish changes" : "Publish"}</button>
          : <button type="button" className="btn sm accent" disabled={blocked} onClick={() => run("review")}>Send for review</button>}
      </header>
      <div aria-live="polite">
        {problems.length > 0 && <div className="json-problems">
          <strong>{problems.length === 1 ? "Please correct this" : `Please correct these ${problems.length} problems`}</strong>
          <ul>{problems.slice(0, 6).map((x, i) => <li key={i}>{x.line > 0 && <button type="button" onClick={() => jump(x.line)}>Line {x.line}</button>}<span>{x.message}</span></li>)}</ul>
          {problems.length > 6 && <p>And {problems.length - 6} more.</p>}
        </div>}
      </div>
      {olderDraft !== null && text !== olderDraft && <div className="json-note">You have saved changes from before the current live version. <button type="button" onClick={() => { setText(olderDraft); setPreview(false); }}>Open them</button></div>}
      {preview && result.ok
        ? <div className="json-preview"><Preview story={result.story} publishedAt={publishedAt} companies={companies} /></div>
        : <div className="json-code">
            <div className="json-gutter" aria-hidden="true"><div style={{ transform: `translateY(${-scroll}px)` }}>{Array.from({ length: lines }, (_, i) => <span key={i} className={marked.has(i + 1) ? "bad" : undefined}>{i + 1}</span>)}</div></div>
            <div className="json-text">
              {[...marked].filter((x) => x > 0).map((x) => <i key={x} style={{ top: PAD + (x - 1) * LINE - scroll }} />)}
              <textarea ref={area} aria-label="Story code in JSON" aria-invalid={problems.length > 0} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" value={text} onChange={(e) => setText(e.target.value)} onScroll={(e) => setScroll(e.currentTarget.scrollTop)} />
            </div>
          </div>}
      {canPublish && (live || hasDraft) && <footer className="json-footer">
        {hasDraft && <button type="button" disabled={busy} onClick={() => run("discard")}>Discard unpublished changes</button>}
        {live && <button type="button" disabled={busy} onClick={() => run("unpublish")}>Unpublish story</button>}
      </footer>}
    </div>
  );
}
