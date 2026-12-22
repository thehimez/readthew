"use client";

import { useState } from "react";

export function AnalyticsChart({points}:{points:{label:string;value:number}[]}) {
  const [active,setActive]=useState<number|null>(null);
  const max=Math.max(1,...points.map(point=>point.value));
  const coordinates=points.map((point,index)=>({x:60+index*100,y:216-point.value/max*190}));
  const line=coordinates.map(point=>`${point.x},${point.y}`).join(" ");
  const area=`60,216 ${line} 660,216`;
  return <div className="analytics-chart-wrap"><svg className="analytics-chart" viewBox="0 0 700 260" role="img" aria-label="Recorded activity over the selected date range" onMouseLeave={()=>setActive(null)}>
    <line x1="52" y1="20" x2="52" y2="216"/><line x1="52" y1="216" x2="680" y2="216"/>
    {[0,1,2,3].map(tick=>{const y=216-tick*65;return <g key={tick}><line x1="52" y1={y} x2="680" y2={y} className="chart-gridline"/><text x="5" y={y+4}>{Math.round(max*tick/3)}</text></g>})}
    <polygon points={area} fill="url(#analytics-area)"/><defs><linearGradient id="analytics-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--studio-orange)" stopOpacity=".2"/><stop offset="1" stopColor="var(--studio-orange)" stopOpacity="0"/></linearGradient></defs>
    <polyline fill="none" stroke="var(--studio-orange)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={line}/>
    {coordinates.map((point,index)=><g key={`${points[index].label}-${index}`} onMouseEnter={()=>setActive(index)} onFocus={()=>setActive(index)} tabIndex={0} role="button" aria-label={`${points[index].label}: ${points[index].value}`}><circle cx={point.x} cy={point.y} r={active===index?7:4}/><text x={point.x} y="244" textAnchor="middle">{points[index].label}</text></g>)}
  </svg>{active!==null&&<div className="analytics-tooltip" role="status"><strong>{points[active].label}</strong><span>{points[active].value} recorded events</span></div>}</div>;
}
