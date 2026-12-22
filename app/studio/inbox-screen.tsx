"use client";

import {useMemo,useState} from "react";
import Link from "next/link";
import {Inbox,Building2,MessageSquare,FileText} from "lucide-react";

export function InboxScreen({applications,feedback,submissions}:{applications:any[];feedback:any[];submissions:any[]}) {
 const [tab,setTab]=useState("All");
 const items=useMemo(()=>[
  ...applications.map(x=>({id:x.id,type:"Founder application",date:x.created_at,title:x.payload?.startup||x.payload?.name||x.payload?.company||"Founder application",status:x.status,href:"/studio?tab=Founder+applications"})),
  ...feedback.map(x=>({id:x.id,type:"Reader feedback",date:x.created_at,title:x.message,status:"Received",href:"/studio?tab=Feedback"})),
  ...submissions.map(x=>({id:x.id,type:"Editorial submission",date:x.updated_at,title:x.title,status:x.status,href:`/studio?tab=Editor&id=${x.id}`})),
 ].filter(x=>tab==="All"||x.type===tab).sort((a,b)=>new Date(b.date||0).getTime()-new Date(a.date||0).getTime()),[applications,feedback,submissions,tab]);
 return <section className="card compact inbox-screen"><div className="tabs">{["All","Founder application","Reader feedback","Editorial submission"].map(x=><button key={x} className={x===tab?"active":""} onClick={()=>setTab(x)}>{x}</button>)}</div>{items.length?items.map(x=><Link key={x.type+x.id} className="listrow inbox-record" href={x.href}><span className="square blue">{x.type.includes("Founder")?<Building2 size={17}/>:x.type.includes("feedback")?<MessageSquare size={17}/>:<FileText size={17}/>}</span><span className="grow"><strong>{x.title}</strong><small>{x.type} · {x.date?new Date(x.date).toLocaleString():"Date unavailable"}</small></span><span className="pill orange">{x.status||"Received"}</span></Link>):<div className="empty"><Inbox size={28}/><h3>You&apos;re all caught up</h3><p>New applications, feedback, and editorial submissions will appear here.</p></div>}</section>;
}
