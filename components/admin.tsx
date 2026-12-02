"use client";
import Link from "next/link";
import { Activity, Flag, Settings, ShieldCheck, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { categories, type Profile } from "@/lib/domain";
import { Brand } from "./brand";
import { api, ErrorText, useSnapshot } from "./client";
import { categoryOptions, CollectionEmpty } from "./questions";

const links=[["Overview","","ShieldCheck"],["Users","users","Users"],["Reports","reports","Flag"],["Communities","communities","Users"],["Analytics","analytics","Activity"]] as const;
export function AdminDenied(){return <main className="shell public-content"><Brand/><div className="panel padded access-panel"><span className="tile-icon violet"><ShieldCheck size={22}/></span><h1>Restricted access</h1><p>Administrator or assigned community moderator access is required.</p><Link className="button button-primary" href="/app">Return to workspace</Link></div></main>;}
export function AdminPanel({view,full}:{view:string;full:boolean}){
  const {state,error,refresh}=useSnapshot();
  const [stats,setStats]=useState<Record<string,number>>({}),[notice,setNotice]=useState(""),[failure,setFailure]=useState("");
  useEffect(()=>{if(full){let active=true;void api<Record<string,number>>("/admin/analytics").then(r=>{if(active)setStats(r);}).catch(e=>{if(active)setFailure(e.message);});return()=>{active=false;};}},[full,view]);
  async function update(path:string,data:unknown){
    setFailure("");setNotice("");
    try {await api(path,"PATCH",data);setNotice("Change saved.");await refresh();}
    catch(e){setFailure((e as Error).message);}
  }
  const title=links.find(item=>item[1]===view)?.[0]??"Overview";
  return <main className="shell admin-page"><div className="section-title"><Brand href="/app"/><Link className="button button-neutral" href="/app">Workspace</Link></div>
    <div className="page-heading"><div className="eyebrow"><ShieldCheck size={16}/> {full?"ADMINISTRATION":"COMMUNITY MODERATION"}</div><h1>{title}</h1><p>Manage members, public places, and reports.</p></div>
    <nav className="filter-tabs" aria-label="Administration">{links.filter(l=>full||l[1]==="reports").map(([label,route])=><Link key={route} className={view===route?"active":""} href={route?"/admin/"+route:"/admin"}>{label}</Link>)}</nav>
    <ErrorText message={failure||error}/>{notice&&<p className="notice" role="status">{notice}</p>}
    {(!view||view==="analytics")&&<div className="summary-grid">{Object.entries(stats).map(([label,value])=><div className="panel stat-card" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>}
    {!view&&<form className="panel padded stack-form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);
      const field=(key:string)=>d.get(key)?Number(d.get(key)):undefined;
      void update("/admin/config",{radius:field("radius"),limit:field("limit"),points:field("points"),category:d.get("category"),minutes:field("minutes")});
    }}><h2><Settings size={18}/> Matching and contribution rules</h2><div className="form-row"><label>Search radius (m)<input type="number" name="radius" min="250" max="30000"/></label>
      <label>Hourly invitations<input type="number" name="limit" min="1" max="20"/></label><label>Helpful points<input type="number" name="points" min="1" max="100"/></label></div>
      <div className="form-row"><label>Category<select name="category">{categoryOptions.map(([id,c])=><option key={id} value={id}>{c.label}</option>)}</select></label><label>Freshness minutes<input type="number" name="minutes" min="1" max="1440"/></label></div>
      <button className="button button-primary">Save configuration</button></form>}
    {view==="users"&&<section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><Users size={18}/></span><h2>Member management</h2></div>
      {state?.adminUsers.map(p=><div key={p.id} className="admin-row"><span><strong>{p.display_name}</strong><small>{p.id}</small></span><label><span className="sr-only">Role for {p.display_name}</span><select aria-label={"Role for "+p.display_name} value={p.role} disabled={p.id===state.profile?.id} onChange={e=>void update("/admin/users/"+p.id,{role:e.target.value as Profile["role"]})}><option value="member">Member</option><option value="moderator">Moderator</option><option value="admin">Administrator</option></select></label>
      <button disabled={p.id===state.profile?.id} className="button button-neutral" onClick={()=>void update("/admin/users/"+p.id,{suspended:!p.suspended})}>{p.suspended?"Reinstate":"Suspend"}</button></div>)}</section>}
    {view==="reports"&&(state?.reports.length?<div className="stack">{state.reports.map(r=><section className="panel padded" key={r.id}><div className="panel-heading"><span className="tile-icon amber"><Flag size={17}/></span><div><h2>{r.reason}</h2><p>{r.status}</p></div></div><div className="inline-actions"><Link className="button button-neutral" href={"/app/questions/"+r.question_id}>Open question</Link>{r.status==="open"&&<><button className="button button-neutral" onClick={()=>void update("/admin/reports/"+r.id,{resolution:"dismiss"})}>Dismiss</button><button className="button button-neutral" onClick={()=>void update("/admin/reports/"+r.id,{resolution:"resolve"})}>Resolve</button><button className="button danger" onClick={()=>{if(window.confirm("Remove the reported content?"))void update("/admin/reports/"+r.id,{resolution:"remove"});}}>Remove content</button></>}</div></section>)}</div>:<CollectionEmpty title="No reports to review" detail="Reports from communities you moderate will appear here."/> )}
    {view==="communities"&&<section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><Users size={18}/></span><h2>Community management</h2></div>{state?.communities.map(c=><Link className="list-link" key={c.id} href={"/app/communities/"+c.id}><strong>{c.name}</strong><span>{c.member_count} members · {c.visibility}</span></Link>)}</section>}
    {view==="analytics"&&<section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><Activity size={18}/></span><h2>Observation windows</h2></div>{categoryOptions.map(([id,c])=><div className="list-link" key={id}><strong>{c.label}</strong><span>Default {categories[id as keyof typeof categories].minutes} min</span></div>)}</section>}
  </main>;
}
