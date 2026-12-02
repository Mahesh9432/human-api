import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { categories, classifyLocally, distanceKm, fallbackAnswer, iso, matchingScore, normalizeQuestion, plusMinutes, questionSimilarity, rewardPoints, safety, type Assignment, type Language, type NetworkEvent, type Notice, type Observation, type Profile, type Question, type Snapshot } from "./domain";
import { demoActor, demoId, earnedBadges, scenarios, seedDemo, type Scenario } from "./seed";

export class Problem extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}
export const demoCookie = "human_api_demo";
const secret = process.env.DEMO_SESSION_SECRET || randomBytes(32).toString("hex");
const directory = process.env.DEMO_DATA_DIR || join(tmpdir(),"human-api-demo");
const locks = new Map<string,Promise<unknown>>();
type DemoState = ReturnType<typeof seedDemo> & {
  assignments: Assignment[]; running: Record<string,{scenario:Scenario; at:number; next:number}>;
  activeProfile: string | null; accounts: { email:string; hash:string; id:string }[]; blocks: string[];
  ratings: string[]; contributors?:Record<string,string>; evidence: Record<string,string>; invited: Record<string,string>; deleted: boolean;
  presence?: {lat:number;lng:number;expires:number};
};

export function signDemo(id: string) { return `${id}.${createHmac("sha256",secret).update(id).digest("hex")}`; }
export function verifyDemo(cookie?: string) {
  if (!cookie || !/^[\da-f-]{36}\.[\da-f]{64}$/i.test(cookie)) return null;
  const id = cookie.split(".")[0];
  return timingSafeEqual(Buffer.from(cookie),Buffer.from(signDemo(id))) ? id : null;
}
function initial(): DemoState {
  const base = seedDemo();
  return {...base,assignments:[],running:{},activeProfile:demoActor,accounts:[],blocks:[],ratings:[],contributors:{},evidence:{},invited:{},deleted:false};
}
function actor(s: DemoState) { return s.users.find(u=>u.id===s.activeProfile) ?? null; }
function requireActor(s: DemoState) {
  const user=actor(s);
  if (!user || user.suspended) throw new Problem(401,"Sign in to continue.");
  return user;
}
function notify(s: DemoState, kind: string, title: string, message: string, question_id: string | null = null) {
  s.notifications.unshift({id:randomUUID(),notification_type:kind,title,message,question_id,read_at:null,created_at:iso()});
}
function record(q: Question, stage: NetworkEvent["stage"], count?: number) { q.events.push({stage,at:iso(),count}); }
function getQuestion(s: DemoState, id: string) {
  const q=s.questions.find(item=>item.id===id && item.status!=="moderated");
  if (!q || !s.communities.some(c=>c.id===q.community_id && (c.visibility==="public" || c.joined))) throw new Problem(404,"Question not found.");
  return q;
}
function advance(s: DemoState) {
  const now=Date.now();
  for (const q of s.questions) {
    if (["open","awaiting","matching"].includes(q.status) && Date.parse(q.expires_at)<=now) {
      q.status="expired";
      if (q.author_id===s.activeProfile) notify(s,"question_expiration","Question expired","No fresh answer was available before the observation window closed.",q.id);
    }
  }
  for (const [id,work] of Object.entries(s.running)) {
    const q=s.questions.find(item=>item.id===id);
    if (!q || q.status==="cancelled" || q.status==="moderated") { delete s.running[id]; continue; }
    const sample=scenarios[work.scenario];
    const n=q.observations.length;
    const elapsed=now-work.at;
    if (q.events.length<4 && elapsed>=850) { record(q,"matched",sample.observations.length||3); q.status="awaiting"; }
    if (!sample.observations.length && elapsed>=4800) {
      q.status="expired"; q.expires_at=iso();
      notify(s,"question_expiration","No current observation","No fictional responder sent an observation for this scenario.",q.id);
      delete s.running[id];
      continue;
    }
    if (work.next<sample.observations.length && elapsed>=1600+work.next*1050) {
      const [response_text,verdict,count]=sample.observations[work.next++];
      q.observations.push({id:randomUUID(),question_id:id,response_text,verdict,count,language:sample.language,observation_time:iso()});
      record(q,"observation");
      if (n===0) notify(s,"response_received","First observation received","A fictional responder sent an observation.",q.id);
    }
    if (sample.observations.length && work.next===sample.observations.length) {
      q.status="synthesizing";
      if (elapsed>=2350+(sample.observations.length-1)*1050) {
        q.answer=fallbackAnswer(q,q.observations,true, [67,52,39]);
        q.status="answered"; q.updated_at=iso(); record(q,"synthesized");
        notify(s,"answer_ready","Fictional answer ready",q.answer!.confidence_level,q.id);
        delete s.running[id];
      }
    }
  }
  if (s.presence && s.presence.expires<=now) s.presence=undefined;
  const me=actor(s);
  if (me) me.presence_expires_at=s.presence?iso(s.presence.expires):null;
}
export async function demoTransaction<T>(id: string, run:(state:DemoState)=>T | Promise<T>) {
  const previous=locks.get(id)??Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
    await mkdir(directory,{recursive:true,mode:0o700});
    const file=join(directory,`${id}.json`);
    let s:DemoState;
    try { s=JSON.parse(await readFile(file,"utf8")) as DemoState; }
    catch(error) {
      if ((error as NodeJS.ErrnoException).code!=="ENOENT") throw error;
      s=initial();
    }
    const original=JSON.stringify(s);
    advance(s);
    const result=await run(s);
    const serialized=JSON.stringify(s);
    if (original===serialized) return result;
    const temp=`${file}.${randomUUID()}`;
    await writeFile(temp,serialized,{mode:0o600});
    await rename(temp,file);
    return result;
  });
  locks.set(id,task);
  try { return await task; } finally { if (locks.get(id)===task) locks.delete(id); }
}
function snapshot(s: DemoState): Snapshot {
  const p=actor(s);
  const me=p?{...p}:null;
  const communities=s.communities.filter(c=>c.visibility==="public" || c.joined);
  const visible=new Set(communities.map(c=>c.id));
  return {
    demo:true,serverTime:Date.now(),profile:me,communities,locations:s.locations.filter(l=>visible.has(l.community_id)),
    questions:s.questions.filter(q=>q.status!=="moderated" && visible.has(q.community_id) && !s.blocks.includes(q.author_id)).sort((a,b)=>b.created_at.localeCompare(a.created_at)),
    assignments:me?s.assignments.filter(a=>a.responder_id===me.id).map(({id,question_id,assignment_status,assigned_at})=>({id,question_id,assignment_status,assigned_at})):[],
    leaderboard:s.users.filter(u=>!u.suspended && !s.blocks.includes(u.id)).map(({id,display_name,contribution_points,reputation_score})=>({id,display_name,contribution_points,reputation_score})).sort((a,b)=>b.contribution_points-a.contribution_points),
    savedLocations:me?s.savedLocations:[],notifications:me?s.notifications:[],reports:[],adminUsers:[],achievements:me?s.achievements:[],recentSearches:me?s.recentSearches:[],
    blockedMembers:me?s.users.filter(u=>s.blocks.includes(u.id)).map(({id,display_name})=>({id,display_name})):[]
  };
}
const owner = (user: Profile,q: Question) => { if (q.author_id!==user.id) throw new Problem(403,"Only the question author can do this."); };
const hashPassword = (password: string, salt: string) => scryptSync(password,salt,48).toString("hex");

// Inputs are parsed at the HTTP boundary. Internal commands are also shared with repository tests.
export type Command = Record<string, unknown>;
export function demoCommand(s: DemoState, op: string, a: Command = {}): unknown {
  if (op==="snapshot") return snapshot(s);
  if (op==="reset") { Object.assign(s,initial(),{presence:undefined}); return {ok:true}; }
  if (op==="auth") {
    const {action,email,password,name}=a as {action:string;email:string;password:string;name?:string};
    if (action==="logout") { s.activeProfile=null; return {ok:true}; }
    if (action==="guest") { if (!s.users.some(u=>u.id===demoActor)) Object.assign(s,initial(),{presence:undefined}); s.activeProfile=demoActor;return {ok:true}; }
    const existing=s.accounts.find(item=>item.email===email);
    if (action==="register") {
      if (existing) throw new Problem(409,"A local demo account already uses that email.");
      const salt=randomBytes(16).toString("hex"), id=randomUUID();
      s.accounts.push({email,hash:`${salt}:${hashPassword(password,salt)}`,id});
      s.users.push({id,display_name:name??"Member",preferred_language:"en",role:"member",reputation_score:0,contribution_points:0,availability_status:false,suspended:false,theme:"dark",notifications_enabled:true});
      s.activeProfile=id;
    } else {
      const [salt,hash]=existing?.hash.split(":")??["missing",""];
      const check=hashPassword(password,salt);
      if (!existing || !timingSafeEqual(Buffer.from(hash),Buffer.from(check))) throw new Problem(401,"Email or password is incorrect.");
      s.activeProfile=existing.id;
    }
    return {ok:true};
  }
  if (op==="question") return getQuestion(s,String(a.id));
  if (op==="evidence-read") {
    getQuestion(s,String(a.id));
    const data=s.evidence[String(a.observationId)];
    if (!data) throw new Problem(404,"Evidence not found.");
    return data;
  }
  const me=requireActor(s);
  if (op==="activity") {
    const contributions=s.questions.flatMap(q=>q.observations.filter(o=>s.contributors?.[o.id]===me.id));
    return {contributions,events:[]};
  }
  if (op==="create-question") {
    const text=String(a.text), lang=a.language as Language, scenario=a.scenario as Scenario|undefined;
    const blocked=safety(text);
    if (blocked) throw new Problem(422,blocked);
    const classification=classifyLocally(text,lang);
    const location=s.locations.find(l=>l.id===a.locationId);
    if (!location) throw new Problem(422,"Select a public location.",classification);
    if (!s.communities.some(c=>c.id===location.community_id && (c.visibility==="public" || c.joined))) throw new Problem(403,"Join this community to ask about its locations.");
    const normalized=normalizeQuestion(text);
    const existing=!scenario && s.questions.find(q=>q.location_id===location.id && q.answer && Date.parse(q.answer.expires_at)>Date.now() && q.status==="answered" && questionSimilarity(q.normalized_question,normalized)>=.85);
    s.recentSearches=[text,...s.recentSearches.filter(item=>item!==text)].slice(0,12);
    if (existing) return {question:existing,reused:true};
    const pending=!scenario && s.questions.find(q=>q.location_id===location.id && q.language===lang && normalizeQuestion(q.normalized_question)===normalized &&
      ["open","matching","awaiting","synthesizing"].includes(q.status) && Date.parse(q.expires_at)>Date.now());
    if (pending) return {question:pending,reused:true};
    const at=iso(), id=randomUUID();
    const category=(a.category??(classification.category==="other"?location.category:classification.category)) as Question["category"];
    const q:Question={id,author_id:me.id,community_id:location.community_id,location_id:location.id,original_question:text,normalized_question:normalized,language:lang,category,
      urgency:classification.urgency,status:scenario?"matching":"open",expires_at:plusMinutes(at,categories[category].minutes),created_at:at,updated_at:at,observations:[],answer:null,saved:false,
      events:[{stage:"received",at},{stage:"classified",at},{stage:"located",at}]};
    if (scenario) s.running[id]={scenario,at:Date.now(),next:0};
    s.questions.unshift(q);
    return {question:q,reused:false};
  }
  if (["respond","verify","cancel","edit","delete","save-question","report-question","dispatch"].includes(op)) {
    const q=getQuestion(s,String(a.id));
    if (op==="save-question") { q.saved=!q.saved; return {saved:q.saved}; }
    if (op==="report-question") {
      s.reports.unshift({id:randomUUID(),question_id:q.id,community_id:q.community_id,reason:String(a.reason),status:"open",created_at:iso()});
      return {ok:true};
    }
    if (op!=="respond") owner(me,q);
    if (op==="delete") {
      s.questions=s.questions.filter(item=>item.id!==q.id); delete s.running[q.id]; return {ok:true};
    }
    if (op==="cancel") {
      if (!["draft","open","matching","awaiting","synthesizing"].includes(q.status)) throw new Problem(409,"This question is no longer open.");
      q.status="cancelled"; q.updated_at=iso(); delete s.running[q.id]; return q;
    }
    if (op==="edit") {
      if (q.observations.length || !["open","matching","awaiting","draft"].includes(q.status)) throw new Problem(409,"Only unanswered, active questions can be edited.");
      if (safety(String(a.text))) throw new Problem(422,safety(String(a.text))!);
      q.original_question=String(a.text); q.normalized_question=normalizeQuestion(q.original_question); q.updated_at=iso();
      return q;
    }
    if (op==="verify" || op==="dispatch") {
      if (["cancelled","moderated"].includes(q.status)) throw new Problem(409,"This question has been closed.");
      q.status="awaiting"; q.updated_at=iso(); q.expires_at=plusMinutes(q.updated_at,categories[q.category].minutes);
      record(q,"matched");
      if (op==="verify" && q.original_question===scenarios.conflict.question) {
        // A third fictional report clarifies that parking conditions can change within minutes.
        q.observations.push({id:randomUUID(),question_id:q.id,response_text:"I found two open bays after a vehicle left. Availability changed while I was watching.",verdict:"yes",count:2,language:"en",observation_time:iso()});
        q.answer=fallbackAnswer(q,q.observations);
        if (q.answer) { q.answer.method="simulation";q.answer.limitations=["Illustrative observations from the demo."]; }
        q.status="answered"; record(q,"observation");record(q,"synthesized");delete s.running[q.id];
      }
      notify(s,"verification_requested","Verification requested","The question is available for additional community observations.",q.id);
      return q;
    }
    if (q.author_id===me.id) throw new Problem(403,"Ask another community member to verify your question.");
    if (!["open","awaiting","answered","matching"].includes(q.status) || Date.parse(q.expires_at)<=Date.now()) throw new Problem(409,"This observation window has closed.");
    const assigned=s.assignments.find(item=>item.question_id===q.id && item.responder_id===me.id);
    if (assigned?.assignment_status==="responded" || q.observations.some(o=>s.contributors?.[o.id]===me.id)) throw new Problem(409,"You already observed this question.");
    const text=String(a.text||({yes:"Yes",no:"No",unsure:"Not sure",note:a.count!=null?`I counted ${a.count}.`:"See photo."}[String(a.verdict)]??"Observation"));
    if (safety(text)) throw new Problem(422,safety(text)!);
    if (a.image && Object.keys(s.evidence).length>=12) throw new Problem(409,"The demo session reached its photo limit.");
    const id=randomUUID();
    const observation:Observation={id,question_id:q.id,response_text:text,language:a.language as Language,verdict:a.verdict as Observation["verdict"],
      count:a.count as number|undefined,observation_time:iso(),evidence:!!a.image,evidence_context:a.image?"Fictional demo attachment.":null};
    q.observations.push(observation);
    (s.contributors??={})[observation.id]=me.id;
    if (a.image) s.evidence[id]=String(a.image);
    if (assigned) assigned.assignment_status="responded";
    else s.assignments.push({id:randomUUID(),question_id:q.id,responder_id:me.id,assignment_status:"responded",assigned_at:iso()});
    record(q,"observation");
    q.answer=fallbackAnswer(q,q.observations);
    if (q.answer) {q.answer.method="simulation";q.answer.limitations=["Observations in a private demo session."];}
    q.status="answered"; q.updated_at=iso(); record(q,"synthesized");
    return q;
  }
  if (op==="rate" || op==="report-response") {
    const q=s.questions.find(item=>item.observations.some(o=>o.id===a.id));
    if (!q) throw new Problem(404,"Observation not found.");
    getQuestion(s,q.id);
    const o=q.observations.find(item=>item.id===a.id)!;
    if (op==="report-response") {
      s.reports.unshift({id:randomUUID(),question_id:q.id,reason:String(a.reason),status:"open",created_at:iso()});return {ok:true};
    }
    owner(me,q);
    if (s.ratings.includes(o.id)) throw new Problem(409,"You already rated this observation.");
    s.ratings.push(o.id);o.rating=Number(a.rating);
    const contributor=s.users.find(u=>u.id===s.contributors?.[o.id]);
    if (contributor && Number(a.rating)>=4) {
      contributor.contribution_points+=rewardPoints(true,q.observations.length>1,contributor.reputation_score>=20);
      contributor.reputation_score+=2;
      if (contributor.id===me.id) s.achievements=earnedBadges.filter((_,i)=>contributor.contribution_points>=[10,50,200][i]);
    }
    return {ok:true};
  }
  if (op==="join" || op==="leave") {
    const c=s.communities.find(item=>item.id===a.id);
    if (!c) throw new Problem(404,"Community not found.");
    if (op==="join" && c.visibility==="private" && !c.joined && s.invited[c.id]!==a.code) throw new Problem(403,"An invitation is required.");
    const next=op==="join";
    if (c.joined!==next) { c.joined=next;c.member_count+=next?1:-1; }
    return c;
  }
  if (op==="create-community") {
    const id=randomUUID(), name=String(a.name);
    const c={id,name,slug:normalizeQuestion(name).replace(/ /g,"-")+"-"+id.slice(0,6),description:String(a.description),community_type:String(a.type),visibility:a.visibility as "public"|"private",joined:true,can_moderate:true,member_count:1};
    s.communities.push(c);
    if (c.visibility==="private") s.invited[id]=randomBytes(8).toString("hex");
    return {...c,invite:s.invited[id]};
  }
  if (op==="create-location") {
    const c=s.communities.find(item=>item.id===a.communityId);
    if (!c?.can_moderate) throw new Problem(403,"A community moderator must manage public places.");
    const place={id:randomUUID(),community_id:c.id,name:String(a.name),address:String(a.address),category:a.category as Question["category"],lat:Number(a.lat),lng:Number(a.lng),verification_status:true};
    s.locations.push(place);return place;
  }
  if (op==="invite" || op==="announcement" || op==="moderator") {
    const c=s.communities.find(item=>item.id===a.communityId);
    if (!c?.can_moderate) throw new Problem(403,"Community moderation access is required.");
    if (op==="invite") {const token=randomBytes(8).toString("hex");s.invited[c.id]=token;return {invite:token};}
    if (op==="moderator") throw new Problem(409,"Community role changes require separate live accounts.");
    const l=s.locations.find(item=>item.id===a.locationId&&item.community_id===c.id);
    if (!l) throw new Problem(422,"Choose a public location in this community.");
    const at=iso(), id=randomUUID(), text=String(a.text);
    s.questions.unshift({id,author_id:me.id,community_id:c.id,location_id:l.id,original_question:text,normalized_question:normalizeQuestion(text),language:me.preferred_language,category:"announcements",urgency:"normal",status:"answered",expires_at:plusMinutes(at,1440),created_at:at,updated_at:at,observations:[],answer:null,events:[],saved:false});
    notify(s,"community_announcement","Verified community announcement",text,id);return {id};
  }
  if (op==="save-location") {
    if (!snapshot(s).locations.some(l=>l.id===a.id)) throw new Problem(404,"Location not found.");
    const id=String(a.id), saved=!s.savedLocations.includes(id);
    s.savedLocations=saved?[...s.savedLocations,id]:s.savedLocations.filter(item=>item!==id);
    return {saved};
  }
  if (op==="profile") {
    const fields=["display_name","preferred_language","availability_status","theme","quiet_hours","notifications_enabled"] as const;
    for (const field of fields) if (a[field]!==undefined) Object.assign(me,{[field]:a[field]});
    if (!me.availability_status) s.presence=undefined;
    if (me.availability_status && me.notifications_enabled!==false) {
      const now=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"numeric",hourCycle:"h23"}).format(new Date());
      const hour=Number(now), quiet=me.quiet_hours;
      if (quiet && (quiet.start<quiet.end?hour>=quiet.start&&hour<quiet.end:hour>=quiet.start||hour<quiet.end)) return me;
      const candidates=s.questions.filter(q=>q.author_id!==me.id && q.status==="open" && Date.parse(q.expires_at)>Date.now() &&
        s.communities.some(c=>c.id===q.community_id&&c.joined) && !s.blocks.includes(q.author_id) && !s.assignments.some(o=>o.question_id===q.id&&o.responder_id===me.id));
      const rank=(q:Question)=>{
        const location=s.locations.find(l=>l.id===q.location_id);
        return matchingScore(s.presence&&location?distanceKm(s.presence,location):-1,me.reputation_score,0,0,0);
      };
      for (const q of candidates.sort((x,y)=>rank(y)-rank(x)).slice(0,Math.max(0,4-s.assignments.filter(item=>item.responder_id===me.id && Date.parse(item.assigned_at)>Date.now()-3600000).length))) {
        s.assignments.unshift({id:randomUUID(),question_id:q.id,responder_id:me.id,assignment_status:"pending",assigned_at:iso()});
        notify(s,"new_question","Nearby observation requested",q.original_question,q.id);
      }
    }
    return me;
  }
  if (op==="presence") {
    if (!me.availability_status) throw new Problem(409,"Enable responder availability before sharing an approximate location.");
    s.presence={lat:Math.round(Number(a.lat)*100)/100,lng:Math.round(Number(a.lng)*100)/100,expires:Date.now()+30*60_000};return {expires_at:iso(s.presence.expires)};
  }
  if (op==="presence-delete") { s.presence=undefined;me.presence_expires_at=null;return {ok:true}; }
  if (op==="block") {
    if (a.id===me.id || !s.users.some(u=>u.id===a.id)) throw new Problem(404,"Member not found.");
    if (a.remove) s.blocks=s.blocks.filter(id=>id!==a.id);
    else s.blocks=[...new Set([...s.blocks,String(a.id)])];
    return {ok:true};
  }
  if (op==="close-account") {
    s.accounts=s.accounts.filter(item=>item.id!==me.id);s.users=s.users.filter(item=>item.id!==me.id);
    s.questions=s.questions.filter(item=>item.author_id!==me.id);s.activeProfile=null;s.presence=undefined;
    return {ok:true};
  }
  if (op==="notice" || op==="notice-all") {
    for (const n of s.notifications) if (op==="notice-all" || n.id===a.id) n.read_at=iso();
    return {ok:true};
  }
  if (op==="accept" || op==="decline") {
    const assignment=s.assignments.find(item=>item.id===a.id && item.responder_id===me.id);
    if (!assignment) throw new Problem(404,"Assignment not found.");
    if (assignment.assignment_status!=="pending") throw new Problem(409,"This invitation has already been handled.");
    assignment.assignment_status=op==="accept"?"accepted":"declined";
    return assignment;
  }
  throw new Problem(404,"Endpoint not found.");
}

export function scenarioLocation(scenario: Scenario) { return demoId(10+scenarios[scenario].place); }
export const demoNoticeWeight = (notices: Notice[]) => notices.filter(n=>!n.read_at).length;
