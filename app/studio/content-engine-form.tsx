"use client";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, Plus, Copy } from "lucide-react";
import { change } from "./actions";

function QueueButton() {
  const { pending } = useFormStatus();
  return <button className="btn accent" disabled={pending}><Plus size={17} />{pending ? "Adding to queue…" : "Generate story"}</button>;
}

export function ContentEngineForm({ models, prompt }: { models: string[]; prompt: string }) {
  const [raw, setRaw] = useState("");
  const [copied, setCopied] = useState(false);
  const requestId = useRef<HTMLInputElement>(null);
  return (
    <div className="engine-columns">
      <form action={change} className="card engine-input stack" noValidate onSubmit={() => { if (requestId.current) requestId.current.value = crypto.randomUUID(); }}>
        <input type="hidden" name="tab" value="Content Engine" />
        <input type="hidden" name="op" value="submit" />
        <input type="hidden" name="id" value="" />
        <input ref={requestId} type="hidden" name="request_id" value="" />
        <div className="row between"><label htmlFor="research-raw">Paste your research</label><button type="button" className="btn" onClick={() => setRaw("# Recommended Story Format\nComparison\n# Title\nExample A vs Example B\n# Short Description\nA short sample comparison for testing the Content Engine.\n# Companies\nExample A | https://example.com\nExample B | https://example.org\n# 60-Second Brief\nCompare the products using verified evidence.\n# Detailed Analysis\nReplace this sample with researched claims and citations before use.\n# Competitive Comparison\n| Criterion | Example A | Example B |\n|---|---|---|\n| Product focus | To verify | To verify |\n# Market Gaps\nNo market gaps identified\n# References\n[1] Example — https://example.com\n# Verification Required\nVerify all claims and sources.")}>Use sample</button></div>
        <textarea id="research-raw" name="raw" required rows={18} value={raw} onChange={(event) => setRaw(event.target.value)} placeholder="Paste the complete research document here…" />
        <p className="small muted">Paste the complete Markdown document. It is stored with the queued job and reviewed before publication.</p>
        <label className="engine-template">Story format
          <select id="research-template" name="template"><option>Auto</option><option>Comparison</option><option>Breakdown</option><option>Perspective</option><option>Gap</option></select>
        </label>
        <QueueButton />
      </form>
      <aside className="card engine-settings stack">
        <h2>Generation settings</h2>
        <label htmlFor="engine-model">AI model</label>
        <select id="engine-model" name="model-display" defaultValue={models[0]} disabled>{models.map((model) => <option key={model}>{model}</option>)}</select>
        <h3>Automatic templates</h3><p className="muted">Auto detects comparisons, startup breakdowns, perspectives and market gap drafts from the research.</p>
        <h3>Citations and company matching</h3><p className="muted">Company domains and references are checked against the submitted source.</p>
        <h3>Logo checks</h3><p className="muted">Missing company SVGs pause the job for asset review. Uploading the logo resumes editorial processing.</p>
        <button className="btn" type="button" onClick={async () => { await navigator.clipboard.writeText(prompt); setCopied(true); }}><Copy size={16} />{copied ? "Prompt copied" : "Copy ChatGPT extraction prompt"}</button>
      </aside>
    </div>
  );
}

export function EngineHero() {
  return <section className="engine-hero"><div className="eyebrow">W / CONTENT ENGINE</div><h2>One paste. Separate drafts.</h2><p>Research in ChatGPT. Let W prepare the layout.</p><a href="/studio?tab=Generation+queue" className="btn">View generation queue <ArrowRight size={17} /></a></section>;
}

export function LaunchBanner({ enabled }: { enabled: boolean }) {
  return <section className="engine-launch"><div><span className="eyebrow">GLOBAL OPERATING MODE</span><strong>{enabled ? "Demo mode · open reading · payments disabled" : "Commercial mode"}</strong></div><a className="btn primary" href="/studio?tab=Launch+mode">Launch settings <ArrowRight size={16} /></a></section>;
}
