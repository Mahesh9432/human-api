"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Activity, Bookmark, BookOpen, Bus, Camera, Check, Clock3, Flag, Globe2, MapPin, MessageCircle, Plus, Radio, Search, ShieldCheck, ShoppingBasket, Sparkles, ThumbsUp } from "lucide-react";
import { categories, freshness, languages, statusLabels, type Category, type Classification, type Language, type Observation, type Place, type Question, type Snapshot } from "@/lib/domain";
import { api, compressPhoto, ErrorText, SpeakButton, VoiceButton } from "./client";
import { NetworkTimeline } from "./network";

export type Action = <T=unknown>(path:string,method?:string,body?:unknown)=>Promise<T|undefined>;
export function age(value:string) {
  const minutes=Math.max(0,Math.floor((Date.now()-Date.parse(value))/60000));
  if(minutes===0)return "Just now";
  if(minutes<60)return `${minutes} min ago`;
  if(minutes<1440)return `${Math.floor(minutes/60)} hr ago`;
  return `${Math.floor(minutes/1440)} d ago`;
}
export const locationFor=(state:Snapshot,q:Question)=>state.locations.find(l=>l.id===q.location_id);
export const categoryOptions=Object.entries(categories).filter(([id])=>id!=="all");
export function timeText(value:string){return new Date(value).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"});}
const icons:Partial<Record<Category,typeof MapPin>>={campus:BookOpen,crowds:ShoppingBasket,transit:Bus,announcements:Radio};
export function CollectionEmpty({title,detail,href,label}:{title:string;detail:string;href?:string;label?:string}){
  return <div className="empty-panel panel"><span className="tile-icon violet"><Activity size={20}/></span><h3>{title}</h3><p>{detail}</p>{href&&<Link className="button button-neutral" href={href}>{label}</Link>}</div>;
}
export function QuestionCard({q,place,action}:{q:Question;place?:Place;action?:Action}) {
  const Icon=icons[q.category]??MapPin;
  const current=q.category==="announcements"?freshness(q.expires_at,q.created_at):freshness(q.answer?.expires_at??q.expires_at,q.observations[0]?.observation_time);
  return <article className="panel question-card"><div className="preview-meta"><span className={`tile-icon ${q.category==="crowds"?"cyan":q.category==="transit"?"amber":"violet"}`}><Icon size={17}/></span><span className="category-tag">{categories[q.category].label}</span><time className="preview-time" dateTime={q.created_at}><Clock3 size={13}/>{age(q.created_at)}</time></div>
    <Link href={`/app/questions/${q.id}`} className="question-link"><h3>{q.original_question}</h3></Link>
    <p className="place-label"><MapPin size={14}/>{place?.name??"Public location"}</p>
    <div className="preview-footer"><span><MessageCircle size={15}/>{q.observations.length} {q.observations.length===1?"observation":"observations"}</span><span className={`fresh-tag ${current.toLowerCase()}`}><i/>{current}</span>
      {action&&<button type="button" className={`icon-button save-button ${q.saved?"filled":""}`} aria-label={q.saved?"Unsave question":"Save question"} title={q.saved?"Unsave question":"Save question"} onClick={()=>void action(`/questions/${q.id}/save`,"POST",{})}><Bookmark size={16}/></button>}</div>
  </article>;
}
export function QuestionGrid({qs,state,action}:{qs:Question[];state:Snapshot;action:Action}) {
  if(!qs.length)return <CollectionEmpty title="No matching questions" detail="Try another filter or ask about a public place." href="/app/ask" label="Ask a question"/>;
  return <div className="feature-grid">{qs.map(q=><QuestionCard key={q.id} q={q} place={locationFor(state,q)} action={action}/>)}</div>;
}
export function SearchBox({defaultValue="",language="en",placeholder="Ask anything about the world around you…"}:{defaultValue?:string;language?:Language;placeholder?:string}) {
  const [text,setText]=useState(defaultValue),[error,setError]=useState("");
  const router=useRouter();
  return <><form className="hero-search app-search" onSubmit={e=>{e.preventDefault();if(text.trim())router.push("/app/ask?q="+encodeURIComponent(text.trim()));}}>
    <Search size={20} className="search-icon"/><input aria-label="Search public conditions" placeholder={placeholder} value={text} onChange={e=>setText(e.target.value)} required minLength={5} maxLength={500}/>
    <VoiceButton language={language} onText={setText} onError={setError}/><button className="button button-primary" type="submit">Ask now</button>
  </form><ErrorText message={error}/></>;
}
export function AskForm({state,initialText="",initialLocation=""}:{state:Snapshot;initialText?:string;initialLocation?:string}) {
  const [text,setText]=useState(initialText),[language,setLanguage]=useState<Language>(state.profile?.preferred_language??"en");
  const [location,setLocation]=useState(initialLocation),[category,setCategory]=useState("");
  const [image,setImage]=useState<string>(),[imageName,setImageName]=useState("");
  const [error,setError]=useState(""),[pending,setPending]=useState(false),[classification,setClassification]=useState<Classification|null>(null);
  const router=useRouter();
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError("");setPending(true);
    try {
      const result=await api<{question:Question;reused:boolean}>("/questions","POST",{text,language,locationId:location||undefined,category:category||undefined,image});
      router.push("/app/questions/"+result.question.id+(result.reused?"?reused=1":""));
    }catch(e){setError((e as Error).message);}finally{setPending(false);}
  }
  async function refine() {
    setError("");setPending(true);
    try {const next=await api<Classification>("/ai/refine-question","POST",{text,language,image});setClassification(next);if(next.category!=="other")setCategory(next.category);}
    catch(e){setError((e as Error).message);}finally{setPending(false);}
  }
  return <div className="two-column"><form className="panel padded stack-form" onSubmit={submit}>
    <label>Your question<textarea value={text} onChange={e=>setText(e.target.value)} rows={4} minLength={5} maxLength={500} required placeholder="Is there a free seat in the college library?"/></label>
    <div className="form-tools"><VoiceButton language={language} onText={setText} onError={setError}/><button type="button" className="button button-neutral" disabled={pending||text.trim().length<5} onClick={()=>void refine()}><Sparkles size={16}/> Refine question</button><span>{text.length}/500</span></div>
    {classification&&<div className="notice"><Sparkles size={16}/><div><strong>{classification.intent}</strong><p>{classification.clarificationQuestion||classification.locationHint||"Confirm the public place before submitting."}</p><small>{classification.freshnessMinutes} min observation window</small></div></div>}
    <label>Public location<select required value={location} onChange={e=>setLocation(e.target.value)}><option value="">Select a public location</option>{state.locations.map(l=><option key={l.id} value={l.id}>{l.name} · {state.communities.find(c=>c.id===l.community_id)?.name}</option>)}</select></label>
    <div className="form-row"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Detect automatically</option>{categoryOptions.map(([id,c])=><option key={id} value={id}>{c.label}</option>)}</select></label>
    <label>Language<select value={language} onChange={e=>setLanguage(e.target.value as Language)}>{Object.entries(languages).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
    <label className="file-control"><Camera size={17}/>{imageName||"Add a photo (optional)"}<input aria-label="Add question photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
      const file=e.target.files?.[0];if(!file)return;
      try{setImage(await compressPhoto(file));setImageName(file.name);}catch(e){setError((e as Error).message);}
    }}/></label>{image&&<button type="button" className="button button-neutral" onClick={()=>{setImage(undefined);setImageName("");}}>Remove photo</button>}
    <ErrorText message={error}/>
    <button type="submit" className="button button-primary" disabled={pending}><Radio size={17}/>{pending?"Submitting…":"Send to community"}</button>
  </form><aside className="panel padded tips-panel"><span className="tile-icon violet"><ShieldCheck size={19}/></span><h2>A good question is observable</h2><p>Ask about a specific public location and a condition someone can check. Use photos without identifiable people or sensitive documents.</p><p>For emergencies in India, call <strong>112</strong>.</p>{!state.locations.length&&<Link className="button button-neutral" href="/app/communities">Find a community</Link>}</aside></div>;
}

export function AnswerCard({question,demo,now}:{question:Question;demo:boolean;now:number}) {
  const answer=question.answer;
  const historical=answer&&Date.parse(answer.expires_at)<=now;
  if(!answer) return <section className="panel padded answer-card" aria-live="polite"><span className="tile-icon violet"><Activity size={19}/></span>
    <h2>{question.status==="expired"?"No current observation":question.category==="announcements"?"Verified community announcement":"Waiting for observations"}</h2>
    <p>{question.status==="expired"?"The observation window closed without a current report.":question.category==="announcements"?question.original_question:question.status==="cancelled"?"The question was cancelled.":"Community observations will appear here as they arrive."}</p></section>;
  const quality=answer.confidence_level;
  const windowStatus=freshness(answer.expires_at,question.observations[0]?.observation_time,now);
  return <section className="panel padded answer-card" aria-live="polite">
    <div className="panel-heading"><span className="tile-icon violet"><Sparkles size={19}/></span><div><h2>{historical?"Past community answer":"Community answer"}</h2><p>{demo?"Simulated summary":answer.method==="gemini"?"Gemini summary":"Observation summary"}</p></div><SpeakButton text={answer.answer_text} language={question.language}/></div>
    <p className="answer-text">{answer.answer_text}</p>
    <div className="answer-chips"><span className={`quality-badge ${quality.startsWith("Low")?"warning":""}`}><ShieldCheck size={15}/>{quality}</span><span className="category-tag"><MessageCircle size={14}/>{answer.response_count} observations</span><span className="category-tag"><Clock3 size={14}/>{historical?"Expired":`${windowStatus} · ${age(answer.generated_at).toLowerCase()}`}</span></div>
    <p className="confidence-explanation">{answer.confidence_explanation}</p>
    {answer.conflicting_observations.length>0&&<div className="warning-panel"><Flag size={16}/><div><strong>Conflicting observations</strong><ul>{answer.conflicting_observations.map((line,i)=><li key={i}>{line}</li>)}</ul></div></div>}
    {answer.limitations.map((item,i)=><p key={i} className="input-note">{item}</p>)}
  </section>;
}
export function ResponseForm({id,language,onSaved,action}:{id:string;language:Language;onSaved:()=>void;action:Action}) {
  const [text,setText]=useState(""),[lang,setLang]=useState(language),[verdict,setVerdict]=useState<Observation["verdict"]>("note");
  const [image,setImage]=useState<string>(),[name,setName]=useState(""),[error,setError]=useState(""),[pending,setPending]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setPending(true);
    const data=new FormData(e.currentTarget);const count=String(data.get("count")??"");
    try{
      const result=await action<Question>(`/questions/${id}/responses`,"POST",{text,verdict,count:count?Number(count):undefined,image,language:lang});
      if(result)onSaved();
    }finally{setPending(false);}
  }
  return <form className="panel padded stack-form" onSubmit={submit}><h2>Add an observation</h2><div className="segmented">{(["yes","no","unsure","note"] as const).map(v=><button className={v===verdict?"active":""} type="button" aria-pressed={v===verdict} onClick={()=>setVerdict(v)} key={v}>{({yes:"Yes",no:"No",unsure:"Not sure",note:"Describe"})[v]}</button>)}</div>
    <label>Observation<textarea value={text} onChange={e=>setText(e.target.value)} placeholder="Describe what you saw…" rows={3} maxLength={700}/></label>
    <div className="form-tools"><VoiceButton language={lang} onText={setText} onError={setError}/><label className="file-control"><Camera size={16}/>{name||"Add photo"}<input aria-label="Attach evidence photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
      const file=e.target.files?.[0];if(file)try{setImage(await compressPhoto(file));setName(file.name);}catch(e){setError((e as Error).message);}
    }}/></label>{image&&<button className="button button-neutral" type="button" onClick={()=>{setName("");setImage(undefined);}}>Remove photo</button>}</div>
    <div className="form-row"><label>Count (optional)<input name="count" type="number" min="0" max="100000"/></label><label>Language<select value={lang} onChange={e=>setLang(e.target.value as Language)}>{Object.entries(languages).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
    <ErrorText message={error}/><button className="button button-primary" disabled={pending}><Plus size={17}/>{pending?"Sending…":"Send observation"}</button><p className="input-note">Share only public conditions and avoid photographing people or sensitive documents.</p>
  </form>;
}

export function QuestionDetail({id,state,action,reused}:{id:string;state:Snapshot;action:Action;reused:boolean}) {
  const snapshotQuestion=state.questions.find(q=>q.id===id);
  const [fetched,setFetched]=useState<Question|null>(null),[notFound,setNotFound]=useState(false);
  const q=snapshotQuestion??fetched;
  const [responding,setResponding]=useState(false),[editing,setEditing]=useState(false),[report,setReport]=useState<string|null>(null),[verified,setVerified]=useState(false);
  const [feedback,setFeedback]=useState("");
  const router=useRouter();
  useEffect(()=>{
    if(snapshotQuestion)return;
    let alive=true;
    void api<Question>("/questions/"+id).then(result=>{if(alive)setFetched(result);}).catch(()=>{if(alive)setNotFound(true);});
    return()=>{alive=false;};
  },[id,snapshotQuestion,state]);
  if(!q)return notFound?<CollectionEmpty title="Question unavailable" detail="It may have been removed or belong to a private community." href="/app/explore" label="Explore questions"/>:<div className="skeleton"/>;
  const place=locationFor(state,q),mine=q.author_id===state.profile?.id;
  const active=!["expired","cancelled","moderated","draft"].includes(q.status)&&Date.parse(q.expires_at)>state.serverTime;
  const assigned=state.assignments.find(a=>a.question_id===q.id);
  return <div className="detail-view"><Link className="back-link" href="/app/explore">‹ Community feed</Link>
    <div className="detail-header"><div><div className="preview-meta"><span className="category-tag">{categories[q.category].label}</span><span className="category-tag">{statusLabels[q.status]}</span></div><h1>{q.original_question}</h1>
      <div className="inline-meta"><span><MapPin size={15}/>{place?.name??"Public location"}</span><span><Clock3 size={15}/>{age(q.created_at)}</span><span><Globe2 size={15}/>{languages[q.language]}</span></div></div>
      <button className={`button button-neutral ${q.saved?"filled":""}`} onClick={()=>void action(`/questions/${id}/save`,"POST",{})}><Bookmark size={16}/>{q.saved?"Saved":"Save"}</button></div>
    {reused&&<div className="notice"><Check size={16}/> {q.answer?"A fresh matching community answer was already available.":"A matching question is already collecting community observations."}</div>}
    {feedback&&<p className="notice" role="status">{feedback}</p>}
    <div className="two-column detail-columns"><div className="stack">
      <AnswerCard question={q} demo={state.demo} now={state.serverTime}/>
      <section className="panel padded">
        <div className="section-title compact-title"><h2>Supporting observations</h2><span className="category-tag">{q.observations.length}</span></div>
        {!q.observations.length&&<p className="muted">No observations have been submitted.</p>}
        {q.observations.map((o,i)=><div key={o.id} className="observation"><div className="avatar avatar-small">{i+1}</div><div className="observation-body">
          <div className="observation-meta"><strong>Community observation</strong><time dateTime={o.observation_time}>{timeText(o.observation_time)}</time></div>
          <p>{o.response_text}</p>{o.evidence&&<Link href={`/api/questions/${q.id}/evidence/${o.id}`} target="_blank" rel="noreferrer"><Camera size={14}/> See evidence</Link>}{o.evidence_context&&<p className="input-note">{o.evidence_context}</p>}
          <div className="mini-actions">{mine&&<button className="text-link" disabled={!!o.rating} onClick={async()=>{if(await action(`/responses/${o.id}/rate`,"POST",{rating:5}))setFeedback("Helpful rating recorded.");}}><ThumbsUp size={14}/>{o.rating?"Rated helpful":"Helpful"}</button>}<button className="text-link" onClick={()=>setReport(o.id)}><Flag size={14}/> Report</button></div>
        </div></div>)}
      </section>
      {responding&&<ResponseForm id={q.id} language={state.profile?.preferred_language??q.language} action={action} onSaved={()=>{setResponding(false);setFeedback("Your observation was submitted.");}}/>}
      {report&&<form className="panel padded stack-form" onSubmit={async e=>{e.preventDefault();const reason=new FormData(e.currentTarget).get("reason");
        if(await action(report==="question"?`/questions/${id}/report`:`/responses/${report}/report`,"POST",{reason})){setReport(null);setFeedback("Report sent for moderation.");}
      }}><label>Why are you reporting this?<textarea name="reason" required minLength={5} maxLength={500}/></label><div className="inline-actions"><button className="button button-primary">Send report</button><button type="button" className="button button-neutral" onClick={()=>setReport(null)}>Cancel</button></div></form>}
      {editing&&<form className="panel padded stack-form" onSubmit={async e=>{e.preventDefault();if(await action(`/questions/${id}`,"PATCH",{text:new FormData(e.currentTarget).get("text")}))setEditing(false);}}><label>Edit question<textarea name="text" defaultValue={q.original_question} required minLength={5} maxLength={500}/></label><button className="button button-primary">Save changes</button></form>}
    </div><aside className="stack"><NetworkTimeline question={q} demo={state.demo}/><div className="panel padded stack">
      {mine&&!["cancelled","moderated"].includes(q.status)&&<button className="button button-neutral" disabled={verified} onClick={async()=>{if(await action(`/questions/${id}/verify`,"POST",{})){setVerified(true);setFeedback("Additional verification requested.");}}}><ShieldCheck size={16}/> Request verification</button>}
      {!mine&&active&&assigned?.assignment_status!=="responded"&&state.profile&&q.category!=="announcements"&&<button className="button button-primary" onClick={()=>setResponding(!responding)}><Plus size={16}/> {responding?"Close observation form":"Add observation"}</button>}
      {mine&&active&&!q.observations.length&&<button className="button button-neutral" onClick={()=>setEditing(!editing)}>Edit question</button>}
      {mine&&q.status==="synthesizing"&&<button className="button button-neutral" onClick={()=>void action("/ai/synthesize","POST",{questionId:id})}>Retry answer synthesis</button>}
      {mine&&active&&!q.answer&&<button className="button button-neutral" onClick={()=>void action(`/questions/${id}/cancel`,"POST",{})}>Cancel question</button>}
      {mine&&<button className="button button-neutral" onClick={async()=>{if(window.confirm("Delete this question and its observations?")&&await action(`/questions/${id}`,"DELETE"))router.push("/app/explore");}}>Delete question</button>}
      <button className="button button-neutral" onClick={()=>setReport("question")}><Flag size={16}/> Report question</button>
    </div></aside></div>
    {place&&<div className="inline-meta related-links"><MapPin size={15}/><Link href={`/app/map?place=${place.id}`}>View public location on map</Link><Link href={`/app/communities/${place.community_id}`}>Related community questions</Link></div>}
  </div>;
}
