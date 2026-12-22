"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, Moon, Search, Share2, Sun, X } from "lucide-react";
import type { Story, Company, Body } from "../lib/content";
import type { ArticleV2 } from "../supabase/functions/process-content-jobs/schema";

type Mode = "quick" | "full" | "compare";
const titleCase = (x: string) => x.replace(/\b\w/g, (c) => c.toUpperCase());
const initials = (name: string) => name.trim().slice(0, 1).toUpperCase() || "W";

function makeLegacy(story: Story, body: Body, companies: Company[]): ArticleV2 {
  const profiles = companies.map((company, i) => ({
    id: `company-${i + 1}`, domain: company.domain, name: company.name,
    description: company.description, source_ids: [] as string[], status: "unverified" as const,
    founders: [], metrics: [],
  }));
  const dimensions = body.matrix.slice(1).flatMap((row, i) => {
    if (row.length < 2) return [];
    return [{ id: `dimension-${i + 1}`, category: "Essentials" as const, label: row[0], values: row.slice(1), source_ids: [] as string[], status: "unverified" as const }];
  });
  const summary = body.sections.filter((section) => !/w perspective/i.test(section.heading)).slice(0, 4).map((section, i) => ({
    id: `takeaway-${i + 1}`, title: section.heading || `Key point ${i + 1}`,
    text: section.text.slice(0, 500), source_ids: [] as string[],
    status: section.label === "Opinion" ? "opinion" as const : "unverified" as const,
  }));
  const perspective = body.sections.find((s) => /perspective|editorial opinion/i.test(s.heading));
  return {
    version: 2,
    claims: [],
    quick_read: { takeaways: summary.slice(0, 5) },
    company_profiles: profiles,
    comparison_dimensions: dimensions,
    timeline: [], advantages: [], customer_problems: [], future_scenarios: [],
    visualizations: [],
    ...(perspective ? { perspective: { text: perspective.text, source_ids: [], status: "opinion" as const } } : {}),
    components: [],
  };
}

export function ArticleV2({ story, body, companies, actions, related }: {
  story: Story; body: Body; companies: Company[]; actions?: React.ReactNode; related?: React.ReactNode;
}) {
  const data = body.article_v2 || makeLegacy(story, body, companies);
  const [mode, setMode] = useState<Mode>("quick");
  const [filter, setFilter] = useState("Essentials");
  const [teamSize, setTeamSize] = useState(5);
  const [timelineCompany, setTimelineCompany] = useState("all");
  const [activeRef, setActiveRef] = useState<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [darkTheme, setDarkTheme] = useState(false);
  const toggleTheme = () => {
    const dark = document.body.classList.toggle("dark");
    document.cookie = `theme=${dark ? "dark" : "light"}; Path=/; SameSite=Lax; Max-Age=31536000`;
    setDarkTheme(dark);
  };
  useEffect(() => {
    const update = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(scrollable > 0 ? Math.min(100, (window.scrollY / scrollable) * 100) : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveRef(null);
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);
  const modes: { id: Mode; label: string; caption: string }[] = [
    { id: "quick", label: "Quick read", caption: "The essentials in about a minute" },
    { id: "full", label: "Full story", caption: "Explore the complete editorial analysis" },
    { id: "compare", label: "Compare", caption: "Compare the available evidence and dimensions" },
  ];
  const dimensions = useMemo(() => data.comparison_dimensions.filter((d) => filter === "All" || d.category === filter), [data.comparison_dimensions, filter]);
  const firstTwo = companies.slice(0, 2);
  const ids = firstTwo.map((_, i) => data.company_profiles[i]?.id || `company-${i + 1}`);
  const refs = body.refs || [];
  const citations = (sourceIds: string[]) => sourceIds.map((sourceId) => {
    const refIndex = Number(sourceId.replace(/^ref-?/i, "")) - 1;
    if (!Number.isInteger(refIndex) || refIndex < 0 || !refs[refIndex]) return null;
    return <button className="w-article-cite" key={sourceId} onClick={() => setActiveRef(refIndex)} aria-label={`Open reference ${refIndex + 1}`}>[{refIndex + 1}]</button>;
  });
  return <div className="w-article-v2" data-mode={mode}>
    <div className="w-article-topline"><a className="w-article-wordmark" href="/" aria-label="W home">W<span>.</span></a><nav aria-label="Article navigation"><a className="active" href="#story">Story</a><a href="#comparison">Comparison</a><a href="#gaps">Market gaps</a></nav><div className="w-article-actions"><button onClick={() => setSearchOpen(true)}><Search size={18}/> Search</button><button className="w-article-icon" aria-label="Toggle color theme" onClick={toggleTheme}>{darkTheme ? <Sun size={18}/> : <Moon size={18}/>}</button><a className="w-article-darkbtn" href="/account">My W <ArrowRight size={17}/></a></div><div className="w-article-progress" style={{ width: `${progress}%` }}/></div>
    <section className="w-article-hero" id="story"><div><div className="w-article-kicker">{story.kind} / {story.category}</div><h1>{story.title}</h1><p className="w-article-dek">{story.summary}</p><div className="w-article-meta"><b>W Editorial</b><span>·</span><time>{story.published_at ? new Date(story.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Editorial review"}</time><span>·</span><span>{mode === "quick" ? "1 min brief" : "3–5 min read"}</span></div><div className="w-article-buttons">{actions}<button onClick={async () => { try { if (navigator.share) await navigator.share({ title: story.title, url: location.href }); else { await navigator.clipboard.writeText(location.href); } } catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; console.error("Article share failed", error); } }}><Share2 size={17}/>Share</button><button onClick={() => setActiveRef(refs.length ? 0 : null)}><BookOpen size={17}/>{refs.length} source references</button></div></div>
      <div className="w-article-duel"><div className="w-article-duel-label">{story.category} · editorial analysis<span> {firstTwo.length ? "Two approaches" : "W story"}</span></div><div className="w-article-duel-grid">{firstTwo.map((c, i) => <div key={c.domain}><div className={`w-article-mark ${i ? "blue" : ""}`}>{c.logo ? <img src={c.logo} alt={`${c.name} logo`} /> : initials(c.name)}</div><strong>{c.name}</strong><small>{c.description || c.domain}</small></div>)}{firstTwo.length > 1 && <b className="w-article-vs">VS</b>}</div><div className="w-article-duel-foot">Company marks use initials unless an approved logo is available.<span>W / {story.kind}</span></div></div>
    </section>
    <div className="w-article-modebar"><div className="w-article-modes" role="tablist" aria-label="Reading mode">{modes.map((m) => <button role="tab" aria-selected={mode === m.id} className={mode === m.id ? "active" : ""} key={m.id} onClick={() => setMode(m.id)}>{m.label}</button>)}</div><span>{modes.find((m) => m.id === mode)?.caption}</span></div>
    <div className="w-article-layout"><main className="w-article-main">
      {mode !== "compare" && <section className="w-article-card w-article-brief" id="brief"><div className="w-article-cardhead"><div><small>THE 60-SECOND BRIEF</small><h2>What matters.</h2></div><b>{data.quick_read.takeaways.length} takeaways</b></div>{data.quick_read.takeaways.length ? data.quick_read.takeaways.map((item, i) => <div className="w-article-point" key={item.id}><span>{i + 1}</span><div><b>{item.title}</b><p>{item.text} {citations(item.source_ids)}</p></div></div>) : <p className="w-article-muted">A concise brief will appear after this article has been converted to the structured editorial format.</p>}</section>}
      {mode !== "compare" && data.company_profiles.length > 0 && <section className="w-article-card" id="companies"><div className="w-article-cardhead"><h2>Meet the companies</h2><small>Company snapshots</small></div><div className="w-article-profiles">{data.company_profiles.map((p, i) => <article className={`w-article-profile ${i ? "blue" : ""}`} key={p.id}><div className="w-article-profiletitle"><span>{initials(p.name)}</span><div><h3>{p.name}</h3><a href={`https://${p.domain}`} rel="noopener noreferrer" target="_blank">{p.domain} ↗</a></div></div><p>{p.description || companies.find((c) => c.domain === p.domain)?.description || "Company profile details have not been added."}</p>{p.founded && <dl><dt>Founded (reported)</dt><dd>{p.founded} {citations(p.source_ids)}</dd></dl>}{p.business_model && <dl><dt>Business model</dt><dd>{p.business_model} {citations(p.source_ids)}</dd></dl>}{p.metrics.map((m) => <dl key={m.id}><dt>{m.label}</dt><dd>{m.value}{m.unit ? ` ${m.unit}` : ""} {citations(m.source_ids)}</dd></dl>)}{p.founders.length > 0 && <details><summary>Founders &amp; relevant experience</summary>{p.founders.map((f) => <p key={f.id}><b>{f.name}</b>{f.role ? ` · ${f.role}` : ""}{f.bio ? ` — ${f.bio}` : ""} {citations(f.source_ids)}</p>)}</details>}</article>)}</div></section>}
      {(mode === "compare" || mode === "full") && data.comparison_dimensions.length > 0 && <section className="w-article-card" id="comparison"><div className="w-article-cardhead"><h2>Where each has an edge</h2><small>Evidence-based comparison</small></div><div className="w-article-filters" aria-label="Comparison filters">{["Essentials", "Technology", "Business", "Evidence", "All"].map((f) => <button key={f} aria-pressed={filter === f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>{f}</button>)}</div><div className="w-article-tablewrap"><table><thead><tr><th>Dimension</th>{firstTwo.map((c) => <th key={c.domain}>{c.name}</th>)}</tr></thead><tbody>{dimensions.map((d) => <tr key={d.id}><th>{d.label}<small>{d.category}</small></th>{firstTwo.map((c, i) => <td key={c.domain}>{d.values[i] || "Not available in supplied research"} {citations(d.source_ids)}</td>)}</tr>)}</tbody></table></div></section>}
      {(mode === "compare" || mode === "full") && data.comparison_dimensions.length === 0 && <section className="w-article-card" id="comparison"><div className="w-article-cardhead"><h2>Compare the available evidence</h2></div><p className="w-article-muted">No structured comparison dimensions are available in this article yet.</p></section>}
      {mode !== "quick" && data.visualizations.length > 0 && <section className="w-article-card" id="visualizations"><div className="w-article-cardhead"><h2>Visual evidence</h2><small>Source-attributed data</small></div><div className="w-article-visuals">{data.visualizations.map((visual) => <article className="w-article-visual" key={visual.id}><h3>{visual.title}</h3>{visual.type === "workflow_diagram" ? <ol className="w-article-workflow">{visual.steps.map((step) => <li key={step.id}><b>{step.label}</b>{step.detail && <span>{step.detail}</span>}{citations(step.source_ids)}</li>)}</ol> : visual.type === "horizontal_bar_chart" ? <div className="w-article-bars">{visual.points.map((point) => <div key={point.id}><span>{point.label}</span><i><b style={{ width: `${Math.max(0, point.value) / Math.max(1, ...visual.points.map((p) => p.value) || 1) * 100}%` }} /></i><strong>{point.value.toLocaleString()}{visual.unit ? ` ${visual.unit}` : ""}</strong>{citations(point.source_ids)}</div>)}</div> : visual.type === "line_chart" ? <div className="w-article-linechart"><svg viewBox="0 0 600 180" role="img" aria-label={visual.title}><polyline fill="none" stroke="currentColor" strokeWidth="4" points={visual.points.map((point, i) => `${i * (600 / Math.max(1, visual.points.length - 1))},${165 - (point.value / Math.max(1, ...visual.points.map((p) => p.value))) * 145}`).join(" ")} />{visual.points.map((point, i) => <circle key={point.id} cx={i * (600 / Math.max(1, visual.points.length - 1))} cy={165 - (point.value / Math.max(1, ...visual.points.map((p) => p.value))) * 145} r="5" />)}</svg><div>{visual.points.map((point) => <span key={point.id}>{point.label} · {point.value.toLocaleString()} {citations(point.source_ids)}</span>)}</div></div> : <div className="w-article-bars">{visual.segments.map((segment) => <div key={segment.id}><span>{segment.label}</span><i><b style={{ width: `${Math.max(0, segment.value) / Math.max(1, visual.segments.reduce((sum, item) => sum + item.value, 0)) * 100}%` }} /></i><strong>{segment.value.toLocaleString()}{visual.unit ? ` ${visual.unit}` : ""}</strong>{citations(segment.source_ids)}</div>)}</div>}</article>)}</div></section>}
      {mode !== "quick" && data.pricing && <section className="w-article-card" id="pricing"><div className="w-article-cardhead"><div><h2>Pricing calculator</h2><small>Based only on sourced pricing inputs</small></div><label className="w-article-team-size">Seats <input type="number" min="1" max="100000" value={teamSize} onChange={(e) => setTeamSize(Math.max(1, Math.min(100000, Number(e.target.value) || 1)))}/></label></div><div className="w-article-pricing">{data.pricing.entries.map((entry) => { const company = data.company_profiles.find((p) => p.id === entry.company_id); const amount = entry.amount * teamSize * (/month/i.test(entry.unit) ? 12 : 1); let display = `${data.pricing!.currency} ${amount.toLocaleString()}`; try { display = new Intl.NumberFormat(undefined, { style: "currency", currency: data.pricing!.currency }).format(amount); } catch { display = `${data.pricing!.currency} ${amount.toLocaleString()}`; } return <article key={entry.id}><small>{company?.name || entry.company_id} · {entry.label}</small><strong>{display}</strong><span>modeled {data.pricing!.period.toLowerCase().includes("month") ? "annual" : data.pricing!.period} total · {entry.unit}</span>{citations(entry.source_ids)}</article>; })}</div><p className="w-article-muted">This calculator multiplies stored, attributed rates by seat count. It does not estimate unlisted fees, discounts, usage or implementation.</p></section>}
      {mode === "full" && data.timeline.length > 0 && <section className="w-article-card" id="timeline"><div className="w-article-cardhead"><h2>How they evolved</h2><div className="w-article-filters"><button className={timelineCompany === "all" ? "active" : ""} aria-pressed={timelineCompany === "all"} onClick={() => setTimelineCompany("all")}>All</button>{data.company_profiles.map((company) => <button key={company.id} className={timelineCompany === company.id ? "active" : ""} aria-pressed={timelineCompany === company.id} onClick={() => setTimelineCompany(company.id)}>{company.name}</button>)}</div></div><div className="w-article-timeline">{data.timeline.filter((e) => timelineCompany === "all" || !e.company_id || e.company_id === timelineCompany).map((e) => <article key={e.id}><time>{e.date}</time><div><b>{e.title}</b><p>{e.detail}</p>{citations(e.source_ids)}</div></article>)}</div></section>}
      {mode !== "quick" && data.advantages.length > 0 && <section className="w-article-card" id="advantages"><div className="w-article-cardhead"><h2>Competitive advantages</h2><small>Editorial assessment</small></div><div className="w-article-profiles">{ids.map((id, i) => <article className={`w-article-adv ${i ? "blue" : ""}`} key={id}><h3>{firstTwo[i]?.name}</h3>{data.advantages.filter((a) => a.company_id === id).map((a) => <p key={a.id}><b>{a.title}</b> — {a.detail} {citations(a.source_ids)}</p>)}</article>)}</div></section>}
      {mode === "full" && body.sections.filter((section) => !(/60[- ]second brief|quick read|companies|competitive comparison|w perspective/i.test(section.heading) && (data.quick_read.takeaways.length > 0 || data.company_profiles.length > 0 || data.comparison_dimensions.length > 0 || !!data.perspective))).map((section, i) => <section className="w-article-card w-article-prose" id={`analysis-${i}`} key={`${section.heading}-${i}`}><div className="w-article-cardhead"><h2>{section.heading}</h2><small>{section.label}</small></div><p>{section.text} {citations(section.source_ids || [])}</p></section>)}
      {data.customer_problems.length > 0 && mode !== "quick" && <section className="w-article-card" id="problems"><div className="w-article-cardhead"><h2>Customer problems and risks</h2></div>{data.customer_problems.map((p) => <article className="w-article-problem" key={p.id}><b>{p.title}</b><p>{p.detail} {citations(p.source_ids)}</p></article>)}</section>}
      {data.future_scenarios.length > 0 && mode === "full" && <section className="w-article-card" id="future"><div className="w-article-cardhead"><h2>Future potential</h2><small>Scenarios, not forecasts</small></div><div className="w-article-scenarios">{data.future_scenarios.map((f) => <article key={f.id}><b>{f.title}</b><p>{f.detail} {citations(f.source_ids)}</p></article>)}</div></section>}
      {data.perspective && mode !== "compare" && <section className="w-article-perspective" id="perspective"><small>W PERSPECTIVE · EDITORIAL OPINION</small><h2>{data.perspective.title || "What this could mean"}</h2><p>{data.perspective.text}</p></section>}
      {related}
      {refs.length > 0 && mode !== "quick" && <section className="w-article-card" id="references"><div className="w-article-cardhead"><h2>Evidence &amp; references</h2><small>{refs.length} sources</small></div><ol className="w-article-references">{refs.map((r, i) => <li key={`${r.url}-${i}`}><button onClick={() => setActiveRef(i)}>[{i + 1}]</button><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title} ↗</a><small>{r.type ? ` · ${titleCase(r.type)}` : ""}{r.published_at ? ` · ${r.published_at}` : ""}{` · ${r.verification_state || "unreviewed"}`}</small></li>)}</ol></section>}
    </main><aside className="w-article-aside"><section className="w-article-card"><h3>On this page</h3><nav>{[["brief", "60-second brief"], ["companies", "Company snapshots"], ["comparison", "Comparison"], ["timeline", "Timeline"], ["advantages", "Competitive advantages"], ["problems", "Customer problems"], ["future", "Future potential"], ["perspective", "W Perspective"], ["gaps", "Market gaps"], ["references", "References"]].map(([id, label]) => <a href={`#${id}`} key={id}>{label}</a>)}</nav></section><section className="w-article-card"><h3>Research transparency</h3><p>Factual claims retain their evidence labels. Editorial interpretation is identified separately.</p><button className="w-article-link" onClick={() => setActiveRef(0)}>Browse references <ArrowRight size={16}/></button></section><section className="w-article-card w-article-deeper"><h3>Go deeper</h3><p>Explore the complete analysis and supporting evidence.</p><button onClick={() => setMode("full")}>Full story <ArrowRight size={16}/></button></section></aside></div>
    {activeRef !== null && refs[activeRef] && <div className="w-article-modal" role="dialog" aria-modal="true" aria-label="Source reference" onClick={(e) => { if (e.target === e.currentTarget) setActiveRef(null); }}><div><button className="w-article-close" onClick={() => setActiveRef(null)} aria-label="Close"><X size={18}/></button><small>REFERENCE {activeRef + 1}</small><h2>{refs[activeRef].title}</h2><p>{refs[activeRef].url}</p><p className="w-article-refmeta">{refs[activeRef].type ? `${titleCase(refs[activeRef].type!)} source` : "Source type not classified"}{refs[activeRef].published_at ? ` · Published ${refs[activeRef].published_at}` : ""} · {refs[activeRef].verification_state || "unreviewed"}</p><a href={refs[activeRef].url} target="_blank" rel="noopener noreferrer">Open source <ArrowRight size={16}/></a></div></div>}
    {searchOpen && <div className="w-article-modal" role="dialog" aria-modal="true" aria-label="Search article" onClick={(e) => { if (e.target === e.currentTarget) setSearchOpen(false); }}><div><button className="w-article-close" onClick={() => setSearchOpen(false)} aria-label="Close"><X size={18}/></button><label htmlFor="article-search">Search this story</label><input id="article-search" autoFocus placeholder="Search this article" onKeyDown={(e) => { if (e.key === "Enter") { const q = e.currentTarget.value.toLowerCase(); const found = [...document.querySelectorAll(".w-article-v2 h2,.w-article-v2 h3,.w-article-v2 p")].find((n) => n.textContent?.toLowerCase().includes(q)); found?.scrollIntoView({ behavior: "smooth", block: "center" }); setSearchOpen(false); }}}/><small>Press Enter to jump to the first matching passage.</small></div></div>}
  </div>;
}
