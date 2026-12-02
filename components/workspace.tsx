"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, Award, Bell, Bookmark, CircleHelp, Compass, Globe2, LayoutGrid, LogOut, Map, MapPin, Menu, Plus, Radio, Search, Settings, ShieldCheck, Users, X, Zap } from "lucide-react";
import { useCallback, useState } from "react";
import { distanceKm, freshness, type Snapshot } from "@/lib/domain";
import { Brand, ModeBadge } from "./brand";
import { api, ErrorText, ThemeButton, useDeviceNotices, useSnapshot } from "./client";
import { AskForm, categoryOptions, CollectionEmpty, QuestionDetail, QuestionGrid, SearchBox, type Action } from "./questions";
import { NetworkMap } from "./network";
import { ActivityView, CommunityView, NotificationsView, PrivacyView, ProfileView, Rankings, ResponderView, SavedView, SettingsView } from "./views";

const IntelligenceMap=dynamic(()=>import("./map"),{ssr:false,loading:()=> <div className="skeleton map-panel"/>});
const navigation=[
  ["Search","",Search],["Explore","explore",Compass],["Intelligence map","map",Map],["Respond","respond",Radio],
  ["Communities","communities",Users],["Leaderboard","leaderboard",Award],["My activity","activity",Activity],["Saved","saved",Bookmark]
] as const;
const headings:Record<string,[string,string]>={
  explore:["Community feed","Browse time-stamped questions and observations from public places."],
  map:["Intelligence map","Explore public locations, observations, and community announcements."],
  ask:["Ask a question","Get a timely observation about a public place."],
  respond:["Responder requests","Choose when to help your community."],
  communities:["Communities","Find a local network or create one for the places you share."],
  leaderboard:["Leaderboard","See who is making helpful contributions in your communities."],
  activity:["My activity","Review your questions, contributions, and recent activity."],
  saved:["Saved items","Return to questions and follow observations from public places."],
  notifications:["Notifications","Review replies, assignments, and community updates."],
  profile:["Your profile","Manage how you appear to your communities."],
  settings:["Settings","Set your preferences for Human API."],
  privacy:["Privacy controls","Manage presence, blocked members, and account deletion."]
};
export function CategorySelect({value,onChange}:{value:string;onChange:(value:string)=>void}) {
  return <label className="sr-only-wrap"><span className="sr-only">Category</span><select aria-label="Category filter" value={value} onChange={e=>onChange(e.target.value)}><option value="all">All categories</option>{categoryOptions.map(([id,{label}])=><option value={id} key={id}>{label}</option>)}</select></label>;
}
function PageHeading({title,subtitle}:{title:string;subtitle:string}) {return <div className="page-heading"><h1>{title}</h1><p>{subtitle}</p></div>;}
export function Workspace({view,id,query,demo}:{view:string;id?:string;query:Record<string,string|undefined>;demo:boolean}) {
  const {state,refresh,error,loaded}=useSnapshot(view==="questions");
  useDeviceNotices(state);
  const [failure,setFailure]=useState(""),[drawer,setDrawer]=useState(false),[collapsed,setCollapsed]=useState(false);
  const router=useRouter();
  const action:Action=useCallback(async<T,>(path:string,method="GET",body?:unknown)=>{
    setFailure("");
    try{const data=await api<T>(path,method,body);if(method!=="GET")await refresh();return data;}
    catch(e){setFailure((e as Error).message);return undefined;}
  },[refresh]);
  const count=state?.notifications.filter(n=>!n.read_at).length??0;
  const profile=state?.profile;
  const titleKey=view==="settings"&&id==="privacy"?"privacy":view;
  const heading=headings[titleKey];
  const locationLabel=state?.communities.find(c=>c.joined)?.name??"Pune, India";
  return <div className={`workspace ${collapsed?"collapsed":""}`}>
    <aside className={`sidebar ${drawer?"drawer-open":""}`} aria-label="Workspace navigation"><div className="sidebar-brand"><Brand href="/app"/><button className="icon-button collapse-button" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} onClick={()=>setCollapsed(!collapsed)}><LayoutGrid size={16}/></button><button className="icon-button close-drawer" aria-label="Close menu" onClick={()=>setDrawer(false)}><X size={20}/></button></div>
      <div className="community-selector"><MapPin size={16}/><span><strong>{locationLabel}</strong><small>Community workspace</small></span></div>
      <Link className="button button-primary sidebar-ask" href="/app/ask" onClick={()=>setDrawer(false)} title="Ask a question"><Plus size={18}/><span>Ask a question</span></Link>
      <nav className="sidebar-links">{navigation.map(([label,route,Icon])=><Link key={label} onClick={()=>setDrawer(false)} aria-current={view===route?"page":undefined} className={view===route?"active":""} href={route?"/app/"+route:"/app"} title={label}><Icon size={18}/><span>{label}</span></Link>)}</nav>
      <div className="sidebar-bottom"><Link href="/app/settings"><Settings size={18}/><span>Settings</span></Link><Link href="/help"><CircleHelp size={18}/><span>Help</span></Link>
        {profile?.role==="admin"&&<Link href="/admin"><ShieldCheck size={18}/><span>Admin</span></Link>}
        <Link className="sidebar-profile" href={profile?"/app/profile":"/login"}><span className="avatar">{profile?.display_name.slice(0,2).toUpperCase()??"HA"}</span><span><strong>{profile?.display_name??"Guest"}</strong><small>{demo?"Demo workspace":"Community member"}</small></span></Link>
      </div>
    </aside>{drawer&&<button type="button" aria-label="Dismiss navigation" className="drawer-overlay" onClick={()=>setDrawer(false)}/>}
    <div className="workspace-body"><header className="workspace-header"><button className="icon-button open-drawer" aria-label="Open menu" onClick={()=>setDrawer(true)}><Menu size={21}/></button>
      <div className="breadcrumb"><Link href="/app">Workspace</Link>{view&&<><span>/</span><strong>{heading?.[0]??"Question details"}</strong></>}</div>
      <div className="workspace-tools"><ModeBadge demo={demo}/><ThemeButton save={theme=>{if(profile)void action("/profile","PATCH",{theme});}}/>
      <Link className="icon-button notification-button" href="/app/notifications" aria-label={count?`Notifications, ${count} unread`:"Notifications"}><Bell size={18}/>{count>0&&<i/>}</Link>
      <Link className="avatar top-avatar" href="/app/profile" aria-label="Your profile">{profile?.display_name.charAt(0).toUpperCase()??"H"}</Link></div></header>
    <main className="app-content">
      <ErrorText message={failure||error}/>
      {!loaded?<div className="state-loading"><div className="skeleton"/><div className="skeleton"/><div className="skeleton"/></div>:
      !state?<CollectionEmpty title="Workspace unavailable" detail="Try refreshing or sign in again." href="/login" label="Sign in"/>:
      !profile&&!["","explore","map","questions","communities","leaderboard"].includes(view)?<CollectionEmpty title="Sign in to continue" detail="Your account keeps questions, contributions, and preferences together." href={"/login?next=/app/"+view} label="Sign in"/>:
      <>
        {heading&&<PageHeading title={heading[0]} subtitle={heading[1]}/>}
        {!view&&<HomeView state={state} action={action}/>}
        {view==="explore"&&<Feed state={state} action={action}/>}
        {view==="map"&&<IntelligenceMap state={state} action={action} initial={query.place??""}/>}
        {view==="ask"&&<AskForm state={state} initialText={query.q?.slice(0,500)} initialLocation={query.place}/>}
        {view==="questions"&&id&&<QuestionDetail key={id} id={id} state={state} action={action} reused={query.reused==="1"}/>}
        {view==="respond"&&<ResponderView state={state} action={action}/>}
        {view==="communities"&&<CommunityView id={id} state={state} action={action}/>}
        {view==="leaderboard"&&<Rankings state={state}/>}
        {view==="activity"&&<ActivityView state={state} action={action}/>}
        {view==="saved"&&<SavedView state={state} action={action}/>}
        {view==="notifications"&&<NotificationsView state={state} action={action}/>}
        {view==="profile"&&<ProfileView state={state} action={action}/>}
        {view==="settings"&&!id&&<SettingsView state={state} action={action} logout={async()=>{await api("/auth/logout","POST",{});router.push("/login");router.refresh();}}/>}
        {view==="settings"&&id==="privacy"&&<PrivacyView state={state} action={action} closed={()=>{router.push("/login");router.refresh();}}/>}
      </>}
    </main></div>
    <nav className="bottom-nav" aria-label="Mobile navigation">{navigation.slice(0,4).map(([label,route,Icon])=><Link key={route} className={view===route?"active":""} href={route?"/app/"+route:"/app"}><Icon size={19}/><span>{route==="map"?"Map":label}</span></Link>)}</nav>
  </div>;
}
function HomeView({state,action}:{state:Snapshot;action:Action}) {
  const recent=state.questions.filter(q=>q.status!=="expired").slice(0,3);
  const suggestions=state.demo?["Is there a free seat in the college library?","Is the vegetable market crowded right now?","गावात आज पाणी आले आहे का?"]:state.questions.slice(0,3).map(q=>q.original_question);
  return <><div className="app-hero"><div><span className="eyebrow"><Radio size={15}/> PUBLIC PLACE SEARCH</span><h1>What’s happening<br/><em>around you?</em></h1>
    <p>Ask about a public place and get observations from your community.</p><SearchBox language={state.profile?.preferred_language}/>
    {suggestions.length>0&&<div className="hero-suggestions"><span>Try asking</span>{suggestions.map((text,i)=><Link key={text} href={`/app/ask?q=${encodeURIComponent(text)}`} className="chip">{state.demo?["Library seats","Market crowds","मराठी"][i]:text}</Link>)}</div>}
    <div className="hero-details"><span><MapPin size={15}/> Pune, India</span><span><Globe2 size={15}/> English · हिन्दी · मराठी</span></div>
  </div><NetworkMap compact/></div>
  <div className="section-title app-section-title"><div><span className="eyebrow"><Activity size={15}/> COMMUNITY FEED</span><h2>Recent questions</h2></div><Link href="/app/explore" className="button button-neutral">Explore feed</Link></div>
  {recent.length?<QuestionGrid qs={recent} state={state} action={action}/>:<CollectionEmpty title="Start the conversation" detail="Ask a question about a public place in your community." href="/app/ask" label="Ask a question"/>}
  {state.recentSearches.length>0&&<section className="panel padded recent-searches"><h2>Recent searches</h2><div className="chips">{state.recentSearches.slice(0,6).map(text=><Link className="chip" key={text} href={"/app/ask?q="+encodeURIComponent(text)}><Search size={14}/>{text}</Link>)}</div></section>}
  {state.demo&&<div className="demo-workspace-link"><Zap size={16}/><Link href="/demo">Run the interactive network demo</Link></div>}</>;
}
function Feed({state,action}:{state:Snapshot;action:Action}) {
  const [view,setView]=useState("All"),[category,setCategory]=useState("all"),[fresh,setFresh]=useState("any"),[search,setSearch]=useState(""),[query,setQuery]=useState(""),[limit,setLimit]=useState(12);
  const [near,setNear]=useState<{lat:number;lng:number}|null>(null),[notice,setNotice]=useState("");
  const filters=["All","Nearby","Trending","Unanswered","Recently answered","My community","Saved"];
  function updateSearch(value:string){setSearch(value);setLimit(12);}
  const qs=state.questions.filter(q=>{
    if(category!=="all"&&q.category!==category)return false;
    if(query&&!q.original_question.toLocaleLowerCase().includes(query.toLocaleLowerCase()))return false;
    if(fresh!=="any"&&freshness(q.answer?.expires_at??q.expires_at,q.observations[0]?.observation_time)!==fresh)return false;
    if(view==="Saved") return q.saved;
    if(view==="Unanswered") return q.observations.length===0&&Date.parse(q.expires_at)>state.serverTime;
    if(view==="Recently answered") return q.status==="answered"&&!!q.answer&&Date.parse(q.answer.expires_at)>state.serverTime;
    if(view==="My community")return state.communities.some(c=>c.id===q.community_id&&c.joined);
    if(view==="Nearby"&&near){const l=state.locations.find(l=>l.id===q.location_id);return l?distanceKm(l,near)<=5:false;}
    if(view==="Nearby")return state.communities.some(c=>c.id===q.community_id&&c.joined);
    return true;
  }).sort((a,b)=>view==="Trending"?b.observations.length-a.observations.length:b.created_at.localeCompare(a.created_at));
  return <><div className="filter-tabs" aria-label="Feed filter">{filters.map(v=><button type="button" key={v} className={view===v?"active":""} aria-pressed={view===v} onClick={()=>{setView(v);setLimit(12);}}>{v}</button>)}</div>
    <div className="filterbar"><form className="filter-search" onSubmit={e=>{e.preventDefault();setQuery(search.trim());}}><Search size={16}/><input aria-label="Filter questions by text" placeholder="Filter questions…" value={search} onChange={e=>{updateSearch(e.target.value);if(!e.target.value)setQuery("");}}/><button className="button button-neutral" type="submit">Filter</button></form><CategorySelect value={category} onChange={value=>{setLimit(12);setCategory(value);}}/>
    <select aria-label="Observation freshness" value={fresh} onChange={e=>{setFresh(e.target.value);setLimit(12);}}>{["any","Fresh","Aging","Expired","Unverified"].map(v=><option key={v} value={v}>{v==="any"?"Any freshness":v}</option>)}</select>
    {view==="Nearby"&&<button className="button button-neutral" onClick={()=>navigator.geolocation?navigator.geolocation.getCurrentPosition(pos=>{setNear({lat:pos.coords.latitude,lng:pos.coords.longitude});setNotice("Showing public places within 5 km.");},()=>setNotice("Location permission unavailable. Showing joined communities."),{timeout:8000}):setNotice("Geolocation is unavailable.")}><MapPin size={15}/> Use my location</button>}</div>
    {notice&&view==="Nearby"&&<p className="input-note" role="status">{notice}</p>}
    <QuestionGrid qs={qs.slice(0,limit)} state={state} action={action}/>
    {qs.length>limit&&<button className="button button-neutral load-more" onClick={()=>setLimit(limit+12)}>Load more questions</button>}
  </>;
}
export function LogoutButton({logout}:{logout:()=>void}){return <button className="button button-neutral" onClick={logout}><LogOut size={16}/> Sign out</button>;}
