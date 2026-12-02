"use client";
import Link from "next/link";
import { Activity, AudioLines, BookOpen, Bus, ChevronDown, CircleHelp, Clock3, Globe2, Layers3, MapPin, MessageCircle, Radio, Search, ShieldCheck, ShoppingBasket, Sparkles, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brand, ModeBadge } from "./brand";
import { NetworkMap } from "./network";
import { ThemeButton, VoiceButton } from "./client";

const examples=[
  {icon:BookOpen,label:"Library seats",text:"Is there a free seat in the college library?",place:"Central Library",category:"Campus",className:"violet",count:3,age:"2 min ago"},
  {icon:ShoppingBasket,label:"Market crowds",text:"Is the vegetable market crowded right now?",place:"Vegetable Market",category:"Crowds",className:"cyan",count:3,age:"5 min ago"},
  {icon:Bus,label:"Bus arrivals",text:"Has the campus bus arrived at the main gate?",place:"Main Gate Bus Stop",category:"Transit",className:"amber",count:3,age:"4 min ago"}
];
const questions=[
  ["How does Human API get its answers?","A question is routed to participating community members. They share public observations, and the answer links back to the reports that support it."],
  ["Can I look up a person or see responders on the map?","No. Human API is for public places and conditions. The map shows public locations. Optional approximate location is used privately for matching and expires after 30 minutes."],
  ["What happens when nobody answers?","The question stays open for its freshness window. If no one contributes, the app says that no current observation is available."],
  ["Which languages can I use?","Ask or respond in English, Hindi, or Marathi. When Gemini is configured, it can synthesize observations in the requester’s language."],
  ["Are the observations in the demo real?","All demo people, conditions, and responses are fictional. You can run the interactive scenarios without an account or external credentials."]
];
export function PublicNav({demo}:{demo:boolean}) {
  return <header className="site-header"><nav className="shell top-nav" aria-label="Main navigation">
    <Brand/>
    <div className="top-links"><Link href="/#how">How it works</Link><Link href="/#examples">Explore</Link><Link href="/#trust">Privacy</Link></div>
    <div className="top-actions"><ThemeButton/><Link className="text-link sign-in" href="/login">Sign in</Link><Link className="button button-primary" href={demo?"/demo":"/app"}>{demo?"Try the demo":"Open Human API"}</Link></div>
  </nav></header>;
}
export function PublicFooter() {
  return <footer className="site-footer"><div className="shell footer-inner"><Brand/><span>Built for the places we share.</span><nav aria-label="Footer"><Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/help">Help</Link></nav></div></footer>;
}
export function Landing({demo}:{demo:boolean}) {
  const [search,setSearch]=useState("");
  const [notice,setNotice]=useState("");
  const router=useRouter();
  const go=(text:string)=>router.push("/app/ask?q="+encodeURIComponent(text.trim()));
  return <><PublicNav demo={demo}/>
    <main>
      <section className="hero shell">
        <div className="hero-copy">
          <span className="hero-label"><Radio size={15}/> COMMUNITY-POWERED SEARCH</span>
          <h1>Search the world <span>beyond the internet.</span></h1>
          <p className="hero-description">Human API connects real-world questions with people who are already there, turning community observations into timely answers.</p>
          <form className="hero-search" onSubmit={e=>{e.preventDefault();if(search.trim())go(search);}}>
            <Search size={20} className="search-icon"/><input aria-label="Ask about a public place" placeholder="Ask anything about the world around you…" value={search} onChange={e=>setSearch(e.target.value)} required minLength={5} maxLength={500}/>
            <VoiceButton language="en" onText={setSearch} onError={setNotice}/>
            <button className="button button-primary search-submit" type="submit">Ask <span className="wide-text">now</span></button>
          </form>
          {notice&&<span className="input-note" role="status">{notice}</span>}
          <div className="hero-suggestions"><span>Try asking</span>{examples.map(({icon:Icon,label,text})=><button onClick={()=>go(text)} className="chip" key={label}><Icon size={14}/>{label}</button>)}</div>
          <div className="hero-details"><span><MapPin size={15}/> Pune, India</span><span><Globe2 size={15}/> English · हिन्दी · मराठी</span><span><ShieldCheck size={15}/> Privacy by design</span></div>
        </div>
        <NetworkMap/>
      </section>
      <section className="shell section section-feed" id="examples">
        <div className="section-title"><div><span className="eyebrow"><Activity size={15}/> COMMUNITY FEED</span><h2>See what’s happening</h2></div><div className="section-title-actions"><ModeBadge/><Link href="/app/explore" className="button button-neutral">Explore questions</Link></div></div>
        <div className="feature-grid">{examples.map(({icon:Icon,text,place,category,className,count,age},i)=><Link className="preview-card panel" key={text} href={demo?"/app/questions/00000000-0000-4000-8000-"+[1000,1003,1002][i].toString(16).padStart(12,"0"):"/app/explore"}>
          <div className="preview-meta"><span className={`tile-icon ${className}`}><Icon size={19}/></span><span className="category-tag">{category}</span><span className="preview-time"><Clock3 size={13}/>{age}</span></div>
          <h3>{text}</h3><p><MapPin size={15}/>{place}</p>
          <div className="preview-footer"><span><MessageCircle size={15}/>{count} observations</span><span className="fresh-tag"><i/> Fresh</span></div>
        </Link>)}</div>
      </section>
      <section className="section how-section" id="how"><div className="shell">
        <div className="section-title"><div><span className="eyebrow"><Layers3 size={15}/> HOW IT WORKS</span><h2>From question to observation</h2></div></div>
        <div className="feature-grid">{[
          {icon:Search,title:"Ask about a public place",copy:"Choose a place such as a campus library, a market, or a bus stop. Human API identifies the information you need and checks for a fresh answer."},
          {icon:Users,title:"Hear from people nearby",copy:"Available community members can answer with a short observation, a count, or a photo. Responders choose when they participate."},
          {icon:Sparkles,title:"See what supports the answer",copy:"Read a summary with timestamps, the source observations, and an explanation of confidence. Disagreements stay visible."}
        ].map(({icon:Icon,title,copy})=><div className="panel how-card" key={title}><span className="tile-icon violet"><Icon size={20}/></span><h3>{title}</h3><p>{copy}</p></div>)}</div>
      </div></section>
      <section className="shell section trust-section" id="trust"><div className="panel trust-panel">
        <div><span className="eyebrow"><ShieldCheck size={15}/> PRIVACY BY DESIGN</span><h2>Share what you see.<br/>Choose when you share.</h2><p>Responders control their availability and whether they share an approximate location. The map shows public places. Observations carry timestamps so communities can see when conditions were reported.</p><Link className="button button-neutral" href="/privacy">Read the privacy policy</Link></div>
        <div className="trust-detail"><span><MapPin size={20}/> Public places only</span><span><Clock3 size={20}/> Approximate presence expires</span><span><AudioLines size={20}/> Participation is voluntary</span></div>
      </div></section>
      <section className="shell section faq-section" id="faq"><div><span className="eyebrow"><CircleHelp size={15}/> HELP</span><h2>Frequently asked<br/>questions</h2></div><div>{questions.map(([question,answer])=><details key={question}><summary>{question}<ChevronDown size={16}/></summary><p>{answer}</p></details>)}</div></section>
      <section className="shell section cta-section"><div className="panel cta-panel"><Radio size={23}/><h2>Ask anywhere. Know what’s there.</h2><p>Follow a question through the network in the interactive demo.</p><Link className="button button-primary" href="/demo">Open the demo</Link></div></section>
    </main><PublicFooter/></>;
}

const info={
  about:{title:"About Human API",lead:"The real world, now searchable.",sections:[
    ["Public questions, local knowledge","Human API helps communities share timely information about public places. It starts with questions such as library capacity, market crowds, and public transport."],
    ["Built for communities in India","The initial product is designed around Pune and supports questions and observations in English, Hindi, and Marathi."],
    ["How answers work","The platform links summaries to time-stamped observations. When sources disagree or information expires, the answer shows that uncertainty."]]},
  privacy:{title:"Privacy policy",lead:"Human API is designed around public places and voluntary observations.",sections:[
    ["Information we process","Live accounts use Supabase Auth. We store your profile, membership, questions, preferences, and contributions to provide the service. The demo uses fictional seed data and temporary local sessions."],
    ["Approximate presence","Sharing is optional. Coordinates are rounded before sending and expire after 30 minutes. Turning off availability removes saved presence. Public maps show only public places."],
    ["Photos and AI","Avoid identifiable people and sensitive documents. Evidence is held in a restricted bucket and is available to users who can read the question. When configured, Gemini processes submitted question text, observations, and photos for classification and summaries."],
    ["Your controls","Change availability, clear presence, block members, report content, and delete your account in Settings and Privacy."]]},
  terms:{title:"Terms of service",lead:"Use Human API for lawful questions and observations about public places.",sections:[
    ["Community participation","Submit honest observations. Respect local rules and other people’s privacy. Only share photos you have permission to share."],
    ["Time-sensitive information","Conditions change, and a confidence level is a descriptive estimate of the evidence. Check official sources for critical decisions."],
    ["Emergency assistance","For emergencies in India, call 112 for official assistance."],
    ["Moderation","Moderators can review reports and remove inappropriate content. Administrators can suspend abusive accounts."]]},
  help:{title:"Help and FAQs",lead:"Find out how public place questions, observations, and privacy controls work.",sections:questions}
};
export function PublicInfo({page,demo}:{page:keyof typeof info;demo:boolean}) {
  const item=info[page];
  return <><PublicNav demo={demo}/><main className="shell public-content"><div className="eyebrow"><CircleHelp size={16}/> HUMAN API</div><h1>{item.title}</h1><p className="page-lead">{item.lead}</p><div className="panel prose-panel">{item.sections.map(([label,detail])=><section key={label}><h2>{label}</h2><p>{detail}</p></section>)}</div></main><PublicFooter/></>;
}
