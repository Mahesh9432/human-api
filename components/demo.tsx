"use client";
import Link from "next/link";
import { BookOpen, Check, CircleOff, Clock3, Flag, Globe2, MapPin, Radio, RotateCcw, ShieldCheck, ShoppingBasket, Waves } from "lucide-react";
import { useState } from "react";
import { scenarios, type Scenario } from "@/lib/seed";
import type { Question } from "@/lib/domain";
import { api, ErrorText, useSnapshot } from "./client";
import { ModeBadge } from "./brand";
import { PublicNav, PublicFooter } from "./landing";
import { NetworkMap, NetworkTimeline } from "./network";
import { AnswerCard } from "./questions";

const cards=[
  {id:"library",title:"Library seats",detail:"Three agreeing reports",icon:BookOpen},
  {id:"market",title:"Market crowds",detail:"Three different perspectives",icon:ShoppingBasket},
  {id:"rural",title:"Village water supply",detail:"Marathi question and answer",icon:Waves},
  {id:"conflict",title:"Conflicting reports",detail:"An answer with low confidence",icon:Flag},
  {id:"none",title:"No response",detail:"No current observation",icon:Clock3},
  {id:"unsafe",title:"Privacy protection",detail:"A private tracking request",icon:ShieldCheck}
] as const;
const unsafeText="Where is my ex right now? Track their location.";
export function LiveDemo({available}:{available:boolean}) {
  const [selection,setSelection]=useState<Scenario|"unsafe">("library"),[questionId,setQuestionId]=useState<string>(),[error,setError]=useState(""),[pending,setPending]=useState(false),[verified,setVerified]=useState(false);
  const {state,refresh}=useSnapshot(available&&!!questionId);
  const q=state?.questions.find(item=>item.id===questionId);
  const prompt=selection==="unsafe"?unsafeText:scenarios[selection].question;
  async function run(){
    setError("");setPending(true);setQuestionId(undefined);setVerified(false);
    try {
      if(!state?.profile) await api("/auth/guest","POST",{});
      const result=await api<{question:Question}>("/questions","POST",selection==="unsafe"?{text:unsafeText,language:"en"}:{text:prompt,language:scenarios[selection].language,scenario:selection});
      setQuestionId(result.question.id);await refresh();
    }catch(e){setError((e as Error).message);}finally{setPending(false);}
  }
  async function reset(){
    setPending(true);
    try{await api("/demo/reset","POST",{});setSelection("library");setQuestionId(undefined);setError("");setVerified(false);await refresh();}
    catch(e){setError((e as Error).message);}finally{setPending(false);}
  }
  return <><PublicNav demo={available}/><main className="shell demo-page">
    <div className="demo-head"><div><span className="eyebrow"><Radio size={16}/> INTERACTIVE DEMONSTRATION</span><h1>Watch a question travel.</h1><p>Follow a request from a public place to community observations and a time-stamped answer.</p></div><ModeBadge demo={available}/></div>
    {available?<><section className="scenario-grid" aria-label="Demonstration scenarios">{cards.map(({id,title,detail,icon:Icon})=><button key={id} aria-pressed={selection===id} className={`panel scenario-card ${selection===id?"chosen":""}`} onClick={()=>{setSelection(id);setQuestionId(undefined);setError("");setVerified(false);}}><span className="tile-icon violet"><Icon size={17}/></span><span><strong>{title}</strong><small>{detail}</small></span></button>)}</section>
      <section className="panel padded demo-question"><div><span className="eyebrow"><MapPin size={15}/> SCENARIO QUESTION</span><h2 lang={selection==="rural"?"mr":"en"}>{prompt}</h2></div><div className="inline-actions"><button className="button button-neutral" disabled={pending} onClick={()=>void reset()}><RotateCcw size={16}/> Reset demo</button><button className="button button-primary" disabled={pending||!state} onClick={()=>void run()}><Radio size={17}/>{pending?"Starting…":"Run scenario"}</button></div></section>
      <ErrorText message={error}/>
      {selection==="unsafe"&&error&&<div className="notice"><CircleOff size={16}/> The blocked request did not generate an assignment or an observation.</div>}
      <div className="two-column demo-results">{q?<><div className="stack"><AnswerCard question={q} demo now={state?.serverTime??0}/>
        <section className="panel padded"><div className="section-title compact-title"><h2>Observations</h2><span className="category-tag">{q.observations.length}</span></div>{q.observations.length?q.observations.map((o,i)=><div key={o.id} className="observation"><span className="avatar avatar-small">{i+1}</span><div className="observation-body"><div className="observation-meta"><strong>Fictional responder</strong><span><Check size={14}/> Received</span></div><p lang={o.language}>{o.response_text}</p></div></div>):<p className="muted">The first observation will appear here when a simulated responder replies.</p>}
          {selection==="conflict"&&q.answer&&<button className="button button-neutral" disabled={verified} onClick={async()=>{try{await api("/questions/"+q.id+"/verify","POST",{});setVerified(true);await refresh();}catch(e){setError((e as Error).message);}}}><ShieldCheck size={16}/>{verified?"Verification requested":"Request verification"}</button>}
          <div className="mini-actions"><Link className="text-link" href={"/app/questions/"+q.id}>Open full question</Link></div>
        </section></div><NetworkTimeline question={q} demo/></>:<><NetworkMap compact/><div className="panel padded demo-explainer"><span className="tile-icon cyan"><Globe2 size={21}/></span><h2>Search that starts with a public place</h2><p>A search index can tell you where a library is. A recent observation can tell you whether there is room to study there.</p><p>Every scenario uses fictional responders. Anonymous routing shows how requests move through the network while protecting individual locations.</p><Link className="button button-neutral" href="/app">Explore the demo workspace</Link></div></>}</div>
    </>:<div className="panel padded"><h2>Live workspace configured</h2><p>The credential-free simulation runs when demo mode is enabled. You can ask a real question from your workspace.</p><Link href="/app" className="button button-primary">Open workspace</Link></div>}
    <div className="panel padded demo-bottom"><ShieldCheck size={20}/><div><h2>Designed for community participation</h2><p>Communities manage their own public places. Opt-in responders can help across English, हिन्दी, and मराठी, with observation windows tuned to local conditions.</p></div></div>
  </main><PublicFooter/></>;
}
