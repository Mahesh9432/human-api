"use client";
import Link from "next/link";
import { Award, Bell, Bookmark, Check, ChevronRight, Clock3, Download, Flag, Globe2, LogOut, MapPin, Radio, ShieldCheck, Trophy, Users, Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { categories, language, languages, type Profile, type Snapshot } from "@/lib/domain";
import { api, ErrorText, setTheme } from "./client";
import { age, categoryOptions, CollectionEmpty, QuestionGrid, timeText, type Action } from "./questions";

type ViewProps={state:Snapshot;action:Action};
type DataForm=(data:Record<string,FormDataEntryValue>)=>void|Promise<void>;
function PanelForm({title,submit,children,button="Save changes"}:{title?:string;submit:DataForm;children:React.ReactNode;button?:string}){
  const [busy,setBusy]=useState(false);
  return <form className="panel padded stack-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await submit(Object.fromEntries(new FormData(e.currentTarget)));}finally{setBusy(false);}}}>{title&&<h2>{title}</h2>}{children}<button className="button button-primary" disabled={busy}>{busy?"Please wait…":button}</button></form>;
}
function Toggle({label,checked,change,description}:{label:string;checked:boolean;change:(next:boolean)=>void;description?:string}) {
  return <div className="setting-row"><div><strong>{label}</strong>{description&&<p>{description}</p>}</div><button type="button" role="switch" aria-checked={checked} aria-label={label} className={`toggle ${checked?"on":""}`} onClick={()=>change(!checked)}><i/></button></div>;
}
export function ResponderView({state,action}:ViewProps) {
  const profile=state.profile;
  const active=state.assignments.filter(a=>a.assignment_status==="pending"||a.assignment_status==="accepted");
  const available=state.questions.filter(q=>q.author_id!==profile?.id&&["open","awaiting","matching"].includes(q.status)&&Date.parse(q.expires_at)>state.serverTime&&state.communities.some(c=>c.id===q.community_id&&c.joined)&&!active.some(a=>a.question_id===q.id));
  return <div className="stack"><section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><Radio size={19}/></span><div><h2>Responder availability</h2><p>Invitations are voluntary and limited to your communities.</p></div></div>
    <Toggle label="Available to respond" checked={!!profile?.availability_status} change={availability_status=>void action("/profile","PATCH",{availability_status})} description="Turn this off at any time to stop invitations."/><Link href="/app/settings/privacy" className="text-link"><ShieldCheck size={16}/> Manage location privacy</Link>
  </section>
  <h2>Assigned requests</h2>
  {!active.length&&<CollectionEmpty title="No new requests" detail="Your community invitations will appear here when you’re available."/>}
  {active.map(a=>{const q=state.questions.find(item=>item.id===a.question_id);return <article className="panel padded request-card" key={a.id}><div><span className="category-tag">{a.assignment_status}</span><h3>{q?.original_question??"Community question"}</h3><p className="muted">{age(a.assigned_at)}</p></div><div className="inline-actions">
    {a.assignment_status==="pending"?<><button className="button button-primary" onClick={()=>void action(`/matching/requests/${a.id}/accept`,"POST",{})}>Accept</button><button className="button button-neutral" onClick={()=>void action(`/matching/requests/${a.id}/decline`,"POST",{})}>Decline</button></>:<Link className="button button-primary" href={"/app/questions/"+a.question_id}>Open request</Link>}
  </div></article>;})}
  {available.length>0&&<><h2>Open in your communities</h2><QuestionGrid qs={available.slice(0,6)} state={state} action={action}/></>}
  </div>;
}
export function CommunityView({state,action,id}:ViewProps&{id?:string}) {
  const [creating,setCreating]=useState(false),[joining,setJoining]=useState(false),[admin,setAdmin]=useState(""),[feedback,setFeedback]=useState("");
  const community=state.communities.find(c=>c.id===id||c.slug===id);
  if(id&&!community)return <CollectionEmpty title="Community unavailable" detail="Check the community link or use a private invitation." href="/app/communities" label="Find a community"/>;
  if(community){
    const places=state.locations.filter(l=>l.community_id===community.id);
    const qs=state.questions.filter(q=>q.community_id===community.id);
    return <div className="stack"><Link href="/app/communities" className="back-link">‹ All communities</Link><section className="panel padded community-hero"><span className="tile-icon violet"><Users size={23}/></span><span className="category-tag">{community.community_type} · {community.visibility}</span><h2>{community.name}</h2><p>{community.description}</p>
      <div className="inline-actions"><span className="inline-meta"><Users size={16}/>{community.member_count} members</span><button className="button button-primary" onClick={()=>void action(`/communities/${community.id}/${community.joined?"leave":"join"}`,"POST",{})}>{community.joined?"Leave":"Join community"}</button></div></section>
      {feedback&&<p className="notice" role="status">{feedback}</p>}
      {community.can_moderate&&<div className="inline-actions"><button className="button button-neutral" onClick={()=>setAdmin(admin==="place"?"":"place")}>Add public place</button><button className="button button-neutral" onClick={()=>setAdmin(admin==="announcement"?"":"announcement")}>Post announcement</button>
        <button className="button button-neutral" onClick={async()=>{const result=await action<{invite:string}>(`/communities/${community.id}/invite`,"POST",{});if(result)setFeedback(`Community ID: ${community.id} · Invite code: ${result.invite}`);}}>Create invitation</button>
        <button className="button button-neutral" onClick={()=>setAdmin(admin==="moderator"?"":"moderator")}>Assign moderator</button>
        <Link className="button button-neutral" href="/admin/reports">Review reports</Link></div>}
      {admin==="place"&&<PanelForm title="Add a public location" button="Add location" submit={async d=>{if(await action("/locations","POST",{...d,communityId:community.id,lat:Number(d.lat),lng:Number(d.lng)})){setAdmin("");setFeedback("Public location added.");}}}>
        <label>Name<input name="name" minLength={2} maxLength={80} required/></label><label>Public address<input name="address" maxLength={160}/></label>
        <div className="form-row"><label>Latitude<input name="lat" type="number" step="any" min="-90" max="90" required/></label><label>Longitude<input name="lng" type="number" step="any" min="-180" max="180" required/></label></div>
        <label>Category<select name="category">{categoryOptions.map(([id,c])=><option key={id} value={id}>{c.label}</option>)}</select></label>
      </PanelForm>}
      {admin==="announcement"&&<PanelForm title="Verified community announcement" button="Publish announcement" submit={async d=>{if(await action(`/communities/${community.id}/announcement`,"POST",d)){setAdmin("");setFeedback("Announcement published.");}}}><label>Announcement<textarea name="text" minLength={5} maxLength={500} required/></label><label>Public location<select name="locationId" required><option value="">Choose location</option>{places.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label></PanelForm>}
      {admin==="moderator"&&<PanelForm title="Assign a community moderator" button="Update member" submit={async d=>{if(await action(`/communities/${community.id}/moderator`,"POST",{id:d.id,enabled:d.enabled==="true"})){setAdmin("");setFeedback("Membership role updated.");}}}><label>Member ID<input name="id" required/></label><label>Role<select name="enabled"><option value="true">Moderator</option><option value="false">Member</option></select></label></PanelForm>}
      <div className="summary-grid">{[["Members",community.member_count],["Public places",places.length],["Questions",qs.length],["Observations",qs.reduce((sum,q)=>sum+q.observations.length,0)]].map(([label,value])=><div className="panel stat-card" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      <h2>Public locations</h2><div className="chips">{places.map(p=><Link className="chip" key={p.id} href={`/app/map?place=${p.id}`}><MapPin size={15}/>{p.name}</Link>)}</div>
      <h2>Community feed</h2><QuestionGrid qs={qs.slice(0,9)} state={state} action={action}/>
      <Link className="button button-neutral preferred-width" href="/app/leaderboard"><Trophy size={16}/> Community leaderboard</Link>
    </div>;
  }
  return <div className="stack"><div className="inline-actions"><button className="button button-primary" onClick={()=>setCreating(!creating)}>Create community</button><button className="button button-neutral" onClick={()=>setJoining(!joining)}>Join by invitation</button></div>
    {feedback&&<p className="notice">{feedback}</p>}
    {creating&&<PanelForm title="Create a community" submit={async data=>{const result=await action<{id:string;invite?:string}>("/communities","POST",data);if(result){setCreating(false);setFeedback(result.invite?`Community ID: ${result.id} · Invite code: ${result.invite}`:"Community created.");}}} button="Create community">
      <label>Name<input name="name" required minLength={2} maxLength={80}/></label><label>Description<textarea name="description" required minLength={5} maxLength={500}/></label>
      <div className="form-row"><label>Community type<select name="type">{["Campus","Neighbourhood","Village","Residential society","Market","Other"].map(t=><option key={t}>{t}</option>)}</select></label><label>Visibility<select name="visibility"><option value="public">Public</option><option value="private">Private invitation</option></select></label></div>
    </PanelForm>}
    {joining&&<PanelForm title="Join a private community" submit={async d=>{if(await action(`/communities/${d.communityId}/join`,"POST",{code:d.code})){setJoining(false);setFeedback("You joined the community.");}}} button="Join community"><label>Community ID<input name="communityId" required/></label><label>Invite code<input name="code" required maxLength={80}/></label></PanelForm>}
    <div className="feature-grid">{state.communities.map(c=><article className="panel preview-card" key={c.id}><div className="preview-meta"><span className="tile-icon violet"><Users size={19}/></span><span className="category-tag">{c.community_type}</span></div><h3><Link href={"/app/communities/"+c.id}>{c.name}</Link></h3><p>{c.description}</p><div className="preview-footer"><span><Users size={15}/>{c.member_count} members</span>{c.joined?<span className="fresh-tag"><i/> Joined</span>:<button type="button" className="button button-neutral" onClick={()=>void action(`/communities/${c.id}/join`,"POST",{})}>Join</button>}</div></article>)}</div>
    {!state.communities.length&&<CollectionEmpty title="No communities yet" detail="Create a community or join a private one by invitation."/>}
  </div>;
}
export function Rankings({state}:{state:Snapshot}) {
  const [limit,setLimit]=useState(10);
  const activity=useActivity(state.profile?.id);
  const week=7*86_400_000;
  const challenge=activity.events.some(event=>event.event_type==="helpful"&&Date.parse(event.created_at)>=state.serverTime-week);
  return <div className="two-column"><section className="panel padded"><div className="panel-heading"><span className="tile-icon amber"><Trophy size={19}/></span><div><h2>Community contributors</h2><p>Ranked by helpful contributions</p></div></div>
    {state.leaderboard.slice(0,limit).map((r,i)=><div className="ranking-row" key={r.id}><span className="rank">{i+1}</span><span className="avatar">{r.display_name.slice(0,2).toUpperCase()}</span><strong>{r.display_name}{r.id===state.profile?.id?" (you)":""}</strong><span><Zap size={14}/>{r.contribution_points} pts</span></div>)}
    {limit<state.leaderboard.length&&<button className="button button-neutral load-more" onClick={()=>setLimit(limit+10)}>More contributors</button>}
    </section><aside className="stack"><section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><Award size={19}/></span><div><h2>Weekly challenge</h2><p>Make a useful observation</p></div></div><p>{challenge?"Challenge complete. A member rated your recent observation helpful.":"Check a public place and earn one helpful rating this week."}</p><Link className="button button-neutral" href="/app/respond">Find a request</Link></section><section className="panel padded"><h2>Your achievements</h2>{state.achievements.length?state.achievements.map(b=><div className="badge-row" key={b.name}><Award size={18}/><div><strong>{b.name}</strong><p>{b.description}</p></div></div>):<p className="muted">Helpful observations earn achievements.</p>}</section></aside></div>;
}
type ActivityData={contributions:{id:string;question_id:string;response_text:string;observation_time:string}[];events:{event_type:string;points:number;created_at:string}[]};
function useActivity(id:string|undefined) {
  const [activity,setActivity]=useState<ActivityData>({contributions:[],events:[]});
  useEffect(()=>{
    if (!id) return;
    let active=true;
    void api<ActivityData>("/profile/activity").then(d=>{if(active)setActivity(d);}).catch(()=>{});
    return()=>{active=false;};
  },[id]);
  return activity;
}
function activeStreak(dates:string[],now:number) {
  const day=(ms:number)=>Math.floor((ms+5.5*3_600_000)/86_400_000);
  const days=new Set(dates.map(value=>day(Date.parse(value))));
  const today=day(now);
  let current=days.has(today)?today:today-1;
  let total=0;
  while(days.has(current)){current--;total++;}
  return total;
}
export function ActivityView({state,action}:ViewProps) {
  const activity=useActivity(state.profile?.id);
  const streak=activeStreak(activity.contributions.map(o=>o.observation_time),state.serverTime);
  const helpful=activity.events.filter(e=>e.event_type==="helpful").length;
  const mine=state.questions.filter(q=>q.author_id===state.profile?.id);
  const rows=Array.from({length:7},(_,i)=>{
    const day=new Date(state.serverTime);day.setDate(day.getDate()-6+i);
    const date=day.toDateString();
    return {day:day.toLocaleDateString("en-IN",{weekday:"short"}),Questions:mine.filter(q=>new Date(q.created_at).toDateString()===date).length,Observations:activity.contributions.filter(o=>new Date(o.observation_time).toDateString()===date).length};
  });
  return <div className="stack"><div className="summary-grid">{[["Questions asked",mine.length],["Answers received",mine.filter(q=>q.answer).length],["Contributions",activity.contributions.length],["Contribution points",state.profile?.contribution_points??0]].map(([label,value])=><div className="panel stat-card" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <section className="panel padded"><div className="section-title compact-title"><h2>Activity this week</h2><div className="chips"><span className="category-tag">{streak} day streak</span><span className="category-tag">{helpful} helpful ratings</span></div></div><div className="chart" role="img" aria-label={rows.map(r=>`${r.day}: ${r.Questions} questions, ${r.Observations} observations`).join("; ")}><ResponsiveContainer width="100%" height={210}><BarChart data={rows} margin={{top:12,right:12,left:0,bottom:4}}><XAxis dataKey="day" stroke="#9f9eb4"/><YAxis allowDecimals={false} stroke="#9f9eb4"/><Tooltip/><Bar dataKey="Questions" fill="#8b76ef" radius={[5,5,0,0]}/><Bar dataKey="Observations" fill="#45d4dd" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></section>
    <h2>Your questions</h2><QuestionGrid qs={mine} state={state} action={action}/>
    <section className="panel padded"><h2>Contribution history</h2>{activity.contributions.length?activity.contributions.map(o=><Link className="list-link" href={"/app/questions/"+o.question_id} key={o.id}><span>{o.response_text}</span><small>{timeText(o.observation_time)}</small></Link>):<p className="muted">Your observations will appear here.</p>}</section>
  </div>;
}
export function SavedView({state,action}:ViewProps) {
  const locations=state.locations.filter(l=>state.savedLocations.includes(l.id));
  const recent=state.questions.filter(q=>locations.some(l=>l.id===q.location_id)&&q.answer&&Date.parse(q.answer.expires_at)>state.serverTime);
  return <div className="stack"><section className="panel padded"><div className="panel-heading"><span className="tile-icon cyan"><Clock3 size={19}/></span><div><h2>Daily community briefing</h2><p>Fresh observations from followed public locations.</p></div></div>
  {recent.length?recent.slice(0,6).map(q=><Link className="list-link" href={"/app/questions/"+q.id} key={q.id}><span>{q.answer?.answer_text}</span><small>{age(q.answer!.generated_at)}</small></Link>):<p className="muted">No current observations for your followed locations.</p>}</section>
  <section className="panel padded"><h2>Followed locations</h2>{locations.length?locations.map(l=><div className="list-link" key={l.id}><Link href={"/app/map?place="+l.id}><MapPin size={16}/> {l.name}</Link><button className="button button-neutral" onClick={()=>void action(`/locations/${l.id}/save`,"POST",{})}>Unfollow</button></div>):<p className="muted">Follow a public place from the intelligence map.</p>}</section>
  <h2>Saved questions</h2>{state.questions.some(q=>q.saved)?<QuestionGrid qs={state.questions.filter(q=>q.saved)} state={state} action={action}/>:<CollectionEmpty title="No saved questions" detail="Use the bookmark button on a question to find it again." href="/app/explore" label="Explore feed"/>}</div>;
}
export function NotificationsView({state,action}:ViewProps) {
  return <div className="stack"><div className="inline-actions"><button className="button button-neutral" disabled={!state.notifications.some(n=>!n.read_at)} onClick={()=>void action("/notifications/read-all","POST",{})}><Check size={16}/> Mark all read</button><Link className="button button-neutral" href="/app/settings">Notification settings</Link></div>
    {!state.notifications.length&&<CollectionEmpty title="You’re up to date" detail="New replies, assignments, and announcements will appear here."/>}
    {state.notifications.map(n=><div className={`panel padded notification-row ${!n.read_at?"unread":""}`} key={n.id}><span className="tile-icon violet"><Bell size={17}/></span><div><h3>{n.question_id?<Link href={"/app/questions/"+n.question_id}>{n.title}</Link>:n.title}</h3><p>{n.message}</p><time dateTime={n.created_at}>{age(n.created_at)}</time></div>{!n.read_at&&<button className="icon-button" aria-label="Mark notification read" onClick={()=>void action("/notifications/"+n.id,"PATCH",{})}><Check size={17}/></button>}</div>)}
  </div>;
}
export function ProfileView({state,action}:ViewProps) {
  const p=state.profile;
  if(!p)return null;
  return <div className="two-column"><PanelForm title="Profile details" submit={async data=>{await action("/profile","PATCH",data);}}>
    <span className="avatar avatar-large">{p.display_name.slice(0,2).toUpperCase()}</span><label>Display name<input name="display_name" defaultValue={p.display_name} required minLength={2} maxLength={70}/></label>
    <label>Preferred language<select name="preferred_language" defaultValue={p.preferred_language}>{Object.entries(languages).map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label>
  </PanelForm><aside className="stack"><section className="panel padded"><h2>Community reputation</h2><div className="stat-pair"><strong>{p.reputation_score}</strong> reputation <strong>{p.contribution_points}</strong> points</div><Link href="/app/activity" className="text-link">View your activity <ChevronRight size={15}/></Link></section><section className="panel padded"><h2>Joined communities</h2>{state.communities.filter(c=>c.joined).map(c=><Link className="list-link" href={"/app/communities/"+c.id} key={c.id}>{c.name}<ChevronRight size={15}/></Link>)}</section></aside></div>;
}
export function SettingsView({state,action,logout}:ViewProps&{logout:()=>Promise<void>}) {
  const p=state.profile;
  const [error,setError]=useState(""),[feedback,setFeedback]=useState("");
  const [device,setDevice]=useState(false);
  useEffect(()=>{const handle=setTimeout(()=>setDevice(localStorage.getItem("human-api-device-notices")==="yes"&&"Notification" in window&&Notification.permission==="granted"),0);return()=>clearTimeout(handle);},[]);
  async function deviceNotices(next:boolean) {
    if (!next) {localStorage.removeItem("human-api-device-notices");setDevice(false);return;}
    if (!("Notification" in window)) {setFeedback("This browser does not support device notifications.");return;}
    try {
      if (await Notification.requestPermission()!=="granted") {setFeedback("Notification permission was not granted.");return;}
      localStorage.setItem("human-api-device-notices","yes");setDevice(true);setFeedback("Browser notifications enabled for this device.");
    } catch {setFeedback("Browser notifications are unavailable.");}
  }
  if(!p)return null;
  async function install(){
    if("serviceWorker" in navigator){setFeedback("Use your browser’s Install app or Add to Home Screen option when it appears.");}
    else setFeedback("This browser does not support application installation.");
  }
  return <div className="two-column"><div className="stack">
    <section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><Globe2 size={19}/></span><div><h2>Appearance and language</h2></div></div>
      <div className="setting-row"><strong>Display theme</strong><select aria-label="Display theme" value={p.theme??"dark"} onChange={e=>{const theme=e.target.value as "dark"|"light";setTheme(theme);void action("/profile","PATCH",{theme});}}><option value="dark">Dark</option><option value="light">Light</option></select></div>
      <div className="setting-row"><strong>Preferred language</strong><select aria-label="Preferred language" value={p.preferred_language} onChange={e=>void action("/profile","PATCH",{preferred_language:language.parse(e.target.value)})}>{Object.entries(languages).map(([id,l])=><option key={id} value={id}>{l}</option>)}</select></div>
    </section>
    <section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><Bell size={19}/></span><div><h2>Notifications</h2></div></div>
      <Toggle label="Community invitations" checked={p.notifications_enabled!==false} change={notifications_enabled=>void action("/profile","PATCH",{notifications_enabled})} description="Allow invitation notifications while available."/>
      <Toggle label="Browser notifications" checked={device} change={value=>void deviceNotices(value)} description="Show notifications on this device while Human API is open."/>
      <div className="setting-row"><strong>Quiet hours</strong><button className="button button-neutral" onClick={()=>void action("/profile","PATCH",{quiet_hours:p.quiet_hours?null:{start:22,end:7}})}>{p.quiet_hours?"Disable":"Enable"}</button></div>
      {p.quiet_hours&&<form className="form-row quiet-form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);void action("/profile","PATCH",{quiet_hours:{start:Number(d.get("start")),end:Number(d.get("end"))}});}}>
        <label>Start hour (IST)<input type="number" name="start" min="0" max="23" defaultValue={p.quiet_hours.start} required/></label><label>End hour (IST)<input type="number" name="end" min="0" max="23" defaultValue={p.quiet_hours.end} required/></label><button className="button button-neutral">Save hours</button></form>}
    </section>
    </div><aside className="stack"><section className="panel padded stack"><h2>Account</h2><Link className="button button-neutral" href="/app/settings/privacy"><ShieldCheck size={16}/> Privacy controls</Link><button className="button button-neutral" onClick={()=>void install()}><Download size={16}/> Install app</button><button className="button button-neutral" onClick={()=>void logout().catch(e=>setError(e.message))}><LogOut size={16}/> Sign out</button><ErrorText message={error}/>{feedback&&<p className="notice">{feedback}</p>}</section></aside></div>;
}
export function PrivacyView({state,action,closed}:ViewProps&{closed:()=>void}) {
  const [feedback,setFeedback]=useState("");
  const [operation,setOperation]=useState("block");
  const p=state.profile;
  const share=useCallback(()=>{
    if(!navigator.geolocation){setFeedback("Geolocation is unavailable on this device.");return;}
    navigator.geolocation.getCurrentPosition(async pos=>{
      const round=(n:number)=>Math.round(n*100)/100;
      if(await action("/presence/update","POST",{lat:round(pos.coords.latitude),lng:round(pos.coords.longitude)}))setFeedback("Approximate presence shared for 30 minutes.");
    },()=>setFeedback("Location permission was unavailable."),{maximumAge:0,timeout:8000,enableHighAccuracy:false});
  },[action]);
  if(!p)return null;
  return <div className="two-column"><div className="stack"><section className="panel padded"><div className="panel-heading"><span className="tile-icon cyan"><MapPin size={19}/></span><div><h2>Approximate presence</h2><p>Location sharing is optional and expires after 30 minutes.</p></div></div>
    <Toggle label="Available to respond" checked={p.availability_status} change={availability_status=>void action("/profile","PATCH",{availability_status})}/>
    <p className="input-note">{p.presence_expires_at?`Presence expires ${timeText(p.presence_expires_at)}.`:"No approximate location is currently shared."}</p>
    <div className="inline-actions"><button className="button button-primary" disabled={!p.availability_status} onClick={share}>Share approximate location</button><button className="button button-neutral" onClick={async()=>{if(await action("/presence","DELETE"))setFeedback("Approximate presence cleared.");}}>Clear presence</button></div>
    {feedback&&<p className="notice" role="status">{feedback}</p>}
  </section>
  <PanelForm title="Block or unblock a member" submit={async d=>{if(await action("/profile/block","POST",{id:d.id,remove:d.operation==="remove"}))setFeedback(d.operation==="remove"?"Member unblocked.":"Member blocked.");}} button="Apply">
    <label>Action<select name="operation" value={operation} onChange={e=>setOperation(e.target.value)}><option value="block">Block</option><option value="remove">Unblock</option></select></label>
    <label>Member<select key={operation} name="id" required><option value="">Choose member</option>{(operation==="remove"?state.blockedMembers:state.leaderboard.filter(u=>u.id!==p.id)).map(u=><option key={u.id} value={u.id}>{u.display_name}</option>)}</select></label>
  </PanelForm></div>
  <aside className="stack"><PanelForm title="Delete account" submit={async d=>{if(await action("/profile/close","POST",{confirmation:d.confirmation}))closed();}} button="Delete my account">
      <p>Remove your profile, questions, observations, and account settings. Type <strong>DELETE</strong> to confirm.</p><label>Confirmation<input name="confirmation" pattern="DELETE" required/></label>
    </PanelForm><Link className="button button-neutral" href="/privacy">Read the privacy policy</Link></aside></div>;
}
export function MemberLabel({profile}:{profile:Profile}){return <><span className="avatar">{profile.display_name.slice(0,2).toUpperCase()}</span><strong>{profile.display_name}</strong></>;}
export const categoryTitle=(id:keyof typeof categories)=>categories[id].label;
export const ReportIcon=Flag;
export const BookmarkIcon=Bookmark;
