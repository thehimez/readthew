"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Eye, History, List, Save } from "lucide-react";

export function EditorShell({ id, title, slug, kind, status, children, versions }: {id:string;title:string;slug:string;kind:string;status:string;children:React.ReactNode;versions:number}) {
  const [tab,setTab]=useState("Story");
  const names=["Story","Comparison","Gaps","Sources","SEO","Review","Versions"];
  const previewPath = `${kind === "Gap" ? "/gaps/" : "/articles/"}${encodeURIComponent(slug)}`;
  return <div className="editor-page"><header className="editor-toolbar"><Link className="btn sm" href="/studio?tab=Content"><ArrowLeft size={15}/> Content</Link><span className="pill">{status}</span><strong className="editor-title-truncate">{title}</strong><Link className="btn sm" href={previewPath} target="_blank"><Eye size={15}/> Preview</Link><span className="editor-version-indicator"><History size={15}/> {versions} versions</span></header><div className="editor-layout"><aside className="card editor-outline"><h3><List size={16}/> Article outline</h3><div className="editor-section-links">{names.map(name=><button type="button" key={name} className={tab===name?"active":""} onClick={()=>{setTab(name);document.getElementById(`editor-panel-${name}`)?.scrollIntoView({behavior:"smooth",block:"start"})}}>{name}</button>)}</div><p className="small muted">Use headings to navigate. Save keeps changes in draft until publication is explicitly updated.</p></aside><main className="editor-canvas">{children}</main></div></div>;
}
