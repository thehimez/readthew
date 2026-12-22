"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Building2, Image as ImageIcon, Pencil, Search, ShieldCheck, Upload } from "lucide-react";
import { AssetUpload } from "./asset-upload";

type Company = {
  name: string;
  domain: string;
  category?: string | null;
  company_assets?: { filename: string; path: string } | { filename: string; path: string }[] | null;
  logoUrl?: string | null;
  storyCount?: number;
};
type Source = { id: string; title: string; url: string; notes?: string | null; evidence?: string | null };

export function LibraryScreen({ companies, sources, selectedDomain = "" }: { companies: Company[]; sources: Source[]; selectedDomain?: string }) {
  const [tab, setTab] = useState("Companies");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const companyRows = useMemo(() => companies.filter(c => `${c.name} ${c.domain}`.toLowerCase().includes(needle)), [companies, needle]);
  const sourceRows = useMemo(() => sources.filter(s => `${s.title} ${s.url} ${s.notes || ""}`.toLowerCase().includes(needle)), [sources, needle]);
  const chosen = companies.find(c => c.domain === selectedDomain);
  const chosenAsset = Array.isArray(chosen?.company_assets) ? chosen.company_assets[0] : chosen?.company_assets;
  const count = tab === "Sources" ? sourceRows.length : companyRows.length;
  const countLabel = tab === "Sources" ? "sources" : tab === "Assets" ? "companies" : "companies";

  return <section className="card compact library-screen">
    <nav className="tabs library-tabs" aria-label="Library sections">
      <button className={tab === "Companies" ? "active" : ""} onClick={() => setTab("Companies")}><Building2 size={16}/> Companies</button>
      <button className={tab === "Assets" ? "active" : ""} onClick={() => setTab("Assets")}><ImageIcon size={16}/> Logos &amp; assets</button>
      <button className={tab === "Sources" ? "active" : ""} onClick={() => setTab("Sources")}><BookOpen size={16}/> Sources</button>
    </nav>
    {selectedDomain && tab !== "Sources" && chosen && <div className="library-upload"><h2>{chosen.name} · {chosen.domain}</h2><p>Upload a sanitized SVG logo. Existing objects are kept if upload fails.</p><AssetUpload domain={chosen.domain} filename={chosenAsset?.filename || `${chosen.domain.replaceAll(".", "-")}.svg`}/></div>}
    <div className="content-toolbar library-toolbar">
      <label className="content-search"><Search size={19} aria-hidden="true"/><input aria-label="Search library" value={q} onChange={e => setQ(e.target.value)} placeholder="Search library"/></label>
      <span className="pill">{count} {countLabel}</span>
    </div>
    {tab === "Sources" ? sourceRows.length ? <div className="library-source-list">{sourceRows.map(source => <article className="library-source" key={source.id}><span className="content-type-icon"><BookOpen size={20}/></span><div className="grow"><strong>{source.title}</strong><a href={source.url} target="_blank" rel="noreferrer">{source.url}<ArrowUpRight size={13}/></a>{source.notes && <p>{source.notes}</p>}</div><span className="pill">{source.evidence ? "Private PDF attached" : "URL source"}</span></article>)}</div> : <div className="empty"><h3>No sources found</h3><p>Sources added through the editor or research pipeline appear here.</p></div>
      : companyRows.length ? <div className={`library-company-grid ${tab === "Assets" ? "library-asset-grid" : ""}`}>
        {companyRows.map(company => {
          const asset = Array.isArray(company.company_assets) ? company.company_assets[0] : company.company_assets;
          const filename = asset?.filename || `${company.domain.replaceAll(".", "-")}.svg`;
          return <article className="card library-company-card" key={company.domain}>
            <div className="library-company-heading">
              {tab === "Assets" ? <span className="library-logo-preview">{company.logoUrl ? <img src={company.logoUrl} alt={`${company.name} logo`}/> : <strong>{company.name.slice(0, 1).toUpperCase()}</strong>}</span> : <span className="square blue"><Building2 size={19}/></span>}
              <div className="grow"><strong>{company.name}</strong><small>{company.domain}</small></div>
              <Link className="content-icon-button" aria-label={`Edit ${company.name}`} title="Edit company" href={`/studio?tab=Companies&id=${encodeURIComponent(company.domain)}`}><Pencil size={18}/></Link>
            </div>
            {tab === "Assets" ? <>
              <div className="library-asset-details"><span>{filename}</span><div className="library-badges"><span className={`pill ${asset ? "green" : "orange"}`}>{asset ? "Asset stored" : "Needs upload"}</span><span className="pill">{company.storyCount || 0} {company.storyCount === 1 ? "story" : "stories"}</span></div></div>
              <div className="library-card-actions"><Link className="btn sm" href={`/studio?tab=Company+assets&id=${encodeURIComponent(company.domain)}`}><Upload size={16}/>{asset ? "Replace SVG" : "Upload SVG"}</Link><span className="library-verification" title="Company asset verification is not tracked in the current database"><ShieldCheck size={16}/> Review state unavailable</span></div>
            </> : <>
              <p className="library-company-category">{company.category || "Uncategorized"}</p>
              <div className="library-company-footer"><span className={`pill ${asset ? "green" : "orange"}`}>{asset ? "Logo stored" : "Logo missing"}</span><Link className="btn sm" href={`/studio?tab=Company+assets&id=${encodeURIComponent(company.domain)}`}>{asset ? "Replace logo" : "Upload logo"}</Link></div>
            </>}
          </article>;
        })}
      </div> : <div className="empty"><h3>No companies found</h3><p>Try another search.</p></div>}
  </section>;
}
