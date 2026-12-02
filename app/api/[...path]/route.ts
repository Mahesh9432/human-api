import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authClient, evidenceBucket, limit, liveMisconfigured, liveMode, privateClient, repository, rpc, snapshot, type LiveSource, type Repository } from "@/lib/backend";
import { normalizePhoto } from "@/lib/evidence";
import { Problem, scenarioLocation } from "@/lib/demo-store";
import { categories, category, distanceKm, language, normalizeQuestion, questionInput, responseInput, safety, textInput, type Question, type Snapshot } from "@/lib/domain";
import { analyzeEvidence, classify, parseImage, synthesize, translate } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 30;
const UUID=z.string().uuid();
const reason=z.object({reason:z.string().trim().min(5).max(500)});
const coords=z.object({lat:z.coerce.number().min(-90).max(90),lng:z.coerce.number().min(-180).max(180)});
const profile=z.object({
  display_name:z.string().trim().min(2).max(70).optional(),preferred_language:language.optional(),availability_status:z.boolean().optional(),
  theme:z.enum(["dark","light"]).optional(),notifications_enabled:z.boolean().optional(),
  quiet_hours:z.object({start:z.number().int().min(0).max(23),end:z.number().int().min(0).max(23)}).refine(x=>x.start!==x.end).nullable().optional()
});
const community=z.object({name:z.string().trim().min(2).max(80),description:z.string().trim().min(5).max(500),type:z.enum(["Campus","Neighbourhood","Village","Residential society","Market","Other"]),visibility:z.enum(["public","private"])});
const location=coords.extend({name:z.string().trim().min(2).max(80),address:z.string().trim().max(160).default(""),communityId:UUID,category});
const creds=z.object({email:z.email().max(254).transform(s=>s.toLowerCase()),password:z.string().min(8).max(100),name:z.string().trim().min(2).max(70).optional()});
const refineInput=z.object({text:textInput,language:language.default("en"),image:z.string().max(1_200_000).optional()});
const options={headers:{"Cache-Control":"private, no-store"}};
const success=(data:unknown,status=200)=>NextResponse.json({data}, {...options,status});
function rejectUnsafe(text:string) {const rejection=safety(text);if(rejection) throw new Problem(422,rejection);}
function photo(input?:string) {
  try { return parseImage(input); }
  catch (error) { throw new Problem(422,(error as Error).message); }
}
function sameOrigin(req: NextRequest) {
  const origin=req.headers.get("origin");
  const hosts=new Set([req.nextUrl.host, process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).host : "", req.headers.get("host"), req.headers.get("x-forwarded-host")?.split(",")[0].trim()]);
  if (req.headers.get("sec-fetch-site")==="cross-site" || (origin && !hosts.has(new URL(origin).host))) throw new Problem(403,"Request origin was rejected.");
}
async function body(req:NextRequest) {
  if (Number(req.headers.get("content-length"))>1_350_000) throw new Problem(413,"Request is too large.");
  if (!req.body) return {};
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new Problem(415,"Expected a JSON request.");
  const reader=req.body.getReader();
  const decoder=new TextDecoder();
  let raw="", bytes=0;
  while (true) {
    const {done,value}=await reader.read();
    if (done) break;
    bytes+=value.length;
    if (bytes>1_350_000) { await reader.cancel();throw new Problem(413,"Request is too large."); }
    raw+=decoder.decode(value,{stream:true});
  }
  if (!raw) return {};
  try { return JSON.parse(raw+decoder.decode()); }
  catch { throw new Problem(400,"Invalid JSON body."); }
}
const addressKey=(req:NextRequest)=>req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";

async function auth(req:NextRequest, action:string, input:unknown) {
  await limit("auth:"+addressKey(req),30,300);
  if (!["register","login","logout","guest","google"].includes(action)) throw new Problem(404,"Endpoint not found.");
  if (!liveMode) {
    if (action==="google") throw new Problem(409,"Google sign-in requires live configuration.");
    const repo=await repository();
    return success(await repo.run("auth",{action,...(["login","register"].includes(action)?creds.parse(input):{})}));
  }
  const auth=await authClient();
  if (action==="guest") throw new Problem(409,"Guest access is available in demo mode.");
  if (action==="logout") { await auth.auth.signOut();return success({ok:true}); }
  const redirectTo=new URL("/auth/callback",process.env.NEXT_PUBLIC_APP_URL||req.nextUrl.origin).toString();
  if (action==="google") {
    if (process.env.NEXT_PUBLIC_GOOGLE_OAUTH!=="true") throw new Problem(404,"Google sign-in is disabled.");
    const {data,error}=await auth.auth.signInWithOAuth({provider:"google",options:{redirectTo}});
    if (error) throw new Problem(400,"Google sign-in could not start.");
    return success({url:data.url});
  }
  const {email,password,name}=creds.parse(input);
  if (action==="register") {
    const {data,error}=await auth.auth.signUp({email,password,options:{data:{display_name:name||"Member"},emailRedirectTo:redirectTo}});
    if (error) throw new Problem(400,"Registration could not be completed. Check your email and password.");
    return success({ok:true,confirmation:!data.session},201);
  }
  const {error}=await auth.auth.signInWithPassword({email,password});
  if (error) throw new Problem(401,"Email or password is incorrect, or the email has not been confirmed.");
  return success({ok:true});
}

async function answerFor(repo:Repository,id:string) {
  if (repo.demo) return (await repo.run<Question>("question",{id})).answer;
  const source=await repo.run<LiveSource>("synthesis-source",{id});
  const result=await synthesize(source,false,source.reputations,source.freshness_minutes);
  if (result) await rpc<boolean>("human_commit_answer",{me:repo.actor,qid:id,expected_version:source.version,payload:result});
  return (await repo.run<Question>("question",{id})).answer;
}
async function addResponse(repo:Repository,id:string,input:unknown) {
  const data=responseInput.parse(input);
  const image=await normalizePhoto(data.image);
  const notes={yes:"Yes",no:"No",unsure:"Not sure",note:data.count!=null?`I counted ${data.count}.`:"See attached photo."};
  const text=data.text||notes[data.verdict];
  rejectUnsafe(text);
  if (repo.demo) return repo.run("respond",{id,...data,text,image:image?`data:${image.mime};base64,${image.data}`:undefined});
  await repo.run("response-eligibility",{id});
  const responseId=randomUUID();
  let storagePath:string|undefined;
  let analysis:Awaited<ReturnType<typeof analyzeEvidence>>|undefined;
  if (image) {
    analysis=await analyzeEvidence(image,text);
    if (analysis.sensitive) throw new Problem(422,"Use evidence without identifiable people, private information, or sensitive documents.");
    storagePath=`${repo.actor}/${responseId}`;
    const {error}=await privateClient().storage.from(evidenceBucket).upload(storagePath,image.bytes,{contentType:image.mime,upsert:false});
    if (error) throw new Problem(503,"The photo could not be saved. Try again or send a text observation.");
  }
  try { await repo.run("respond",{id,...data,image:undefined,text,responseId,storagePath,mime:image?.mime,analysis}); }
  catch(error) { if (storagePath && error instanceof Problem && error.status<500) await privateClient().storage.from(evidenceBucket).remove([storagePath]);throw error; }
  try { await answerFor(repo,id); } catch (error) { console.error("Observation saved. Synthesis will need a retry.",error instanceof Problem?error.status:"error"); }
  return repo.run("question",{id});
}
async function readEvidence(repo:Repository,id:string,observationId:string) {
  if (repo.demo) {
    const data=photo(await repo.run<string>("evidence-read",{id,observationId}));
    if (!data) throw new Problem(404,"Evidence not found.");
    return new NextResponse(new Uint8Array(data.bytes),{headers:{...options.headers,"Content-Type":data.mime,"X-Content-Type-Options":"nosniff"}});
  }
  const item=await repo.run<{storage_path:string;evidence_type:string}>("evidence-read",{id,observationId});
  const {data,error}=await privateClient().storage.from(evidenceBucket).download(item.storage_path);
  if (error || !data) throw new Problem(404,"Evidence not found.");
  return new NextResponse(data,{headers:{...options.headers,"Content-Type":item.evidence_type,"X-Content-Type-Options":"nosniff"}});
}
async function closeAccount(repo:Repository,input:unknown) {
  z.object({confirmation:z.literal("DELETE")}).parse(input);
  if (repo.demo) return repo.run("close-account");
  const storage=privateClient().storage.from(evidenceBucket);
  for (let batch=0;batch<100;batch++) {
    const {data,error}=await storage.list(repo.actor!,{limit:100});
    if (error) throw new Problem(503,"Account evidence could not be removed. Try again.");
    if (!data?.length) break;
    const result=await storage.remove(data.map(file=>`${repo.actor}/${file.name}`));
    if (result.error) throw new Problem(503,"Account evidence could not be removed. Try again.");
  }
  const c=await authClient();
  const {error}=await privateClient().auth.admin.deleteUser(repo.actor!);
  if (error) throw new Problem(503,"Account deletion could not be completed.");
  await c.auth.signOut({scope:"local"});
  return {ok:true};
}
async function handle(req:NextRequest,p:string[]) {
  const method=req.method;
  const [root,item,action,extra]=p;
  if (method!=="GET") sameOrigin(req);
  if (root==="health" && p.length===1 && method==="GET") return success({mode:liveMode?"live":"demo",ok:true,configurationRequired:liveMisconfigured});
  if (root==="cron" && item==="expire" && method==="GET" && p.length===2) {
    const secret=process.env.CRON_SECRET;
    const supplied=req.headers.get("authorization")??"";
    const expected="Bearer "+secret;
    if (!secret || supplied.length!==expected.length || !timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))) throw new Problem(401,"Cron authentication is required.");
    if (!liveMode) return success({expired:0,evidenceRemoved:0});
    const expired=await rpc<number>("human_expire");
    const paths=await rpc<string[]>("human_pending_evidence_cleanup");
    if (paths.length) {
      const {error}=await privateClient().storage.from(evidenceBucket).remove(paths);
      if (error) throw new Problem(503,"Evidence cleanup will retry on the next maintenance run.");
      await rpc("human_ack_evidence_cleanup",{paths});
    }
    return success({expired,evidenceRemoved:paths.length});
  }
  const input=method==="GET"||method==="DELETE"?{}:await body(req);
  if (root==="auth" && p.length===2 && method==="POST") return auth(req,item,input);
  if (root==="config" && p.length===1 && method==="GET") return success({demo:!liveMode,googleOAuth:liveMode&&process.env.NEXT_PUBLIC_GOOGLE_OAUTH==="true"});
  if (!liveMode && root!=="state" && method!=="GET") await limit("demo-ip:"+addressKey(req),150);
  const repo=await repository();
  if (root==="state" && p.length===1 && method==="GET") return success(await snapshot(repo));
  if (method!=="GET") await limit(`${repo.key}:${root}`,root==="ai"?12:45);
  if (root==="demo" && item==="reset" && p.length===2 && method==="POST" && repo.demo) return success(await repo.run("reset"));
  if (root==="questions") {
    if (p.length===1 && method==="POST") {
      const data=questionInput.parse(input);
      rejectUnsafe(data.text);
      const image=await normalizePhoto(data.image);
      if (data.scenario && !repo.demo) throw new Problem(400,"Scenarios are only available in demo mode.");
      const result=repo.demo?null:await classify(data.text,data.language,image);
      if (result?.safetyStatus && result.safetyStatus!=="allowed") throw new Problem(422,"This question may include private or unsafe information. Ask about a public location or condition.");
      const id=data.locationId||(data.scenario&&scenarioLocation(data.scenario));
      if (!id) throw new Problem(422,result?.clarificationQuestion||"Select a public location.",result);
      const payload = {...data,locationId:id,image:undefined,normalized:normalizeQuestion(result?.normalizedQuestion||data.text),urgency:result?.urgency??"normal",category:data.category||(result?.category==="other"?undefined:result?.category)};
      return success(await repo.run("create-question",payload),201);
    }
    if (p.length===1 && method==="GET") {
      const q=req.nextUrl.searchParams;
      const args=z.object({limit:z.coerce.number().int().min(1).max(80).default(24),offset:z.coerce.number().int().min(0).default(0),category:category.optional(),query:z.string().max(120).optional()}).parse(Object.fromEntries(q));
      const state=await snapshot(repo);
      const filtered=state.questions.filter(item=>(!args.category||item.category===args.category)&&(!args.query||item.normalized_question.includes(normalizeQuestion(args.query))));
      return success({items:filtered.slice(args.offset,args.offset+args.limit),total:filtered.length});
    }
    const id=UUID.parse(item);
    if (p.length===2 && method==="GET") return success(await repo.run("question",{id}));
    if (p.length===2 && method==="DELETE") return success(await repo.run("delete",{id}));
    if (p.length===2 && method==="PATCH") {
      const {text}=z.object({text:textInput}).parse(input);rejectUnsafe(text);
      return success(await repo.run("edit",{id,text,normalized:normalizeQuestion(text)}));
    }
    if (p.length===3 && method==="POST" && ["verify","cancel","save","report"].includes(action)) {
      const op=action==="save"?"save-question":action==="report"?"report-question":action;
      return success(await repo.run(op,{id,...(action==="report"?reason.parse(input):{})}));
    }
    if (action==="responses" && p.length===3 && method==="GET") return success((await repo.run<Question>("question",{id})).observations);
    if (action==="responses" && p.length===3 && method==="POST") return success(await addResponse(repo,id,input),201);
    if (action==="evidence" && p.length===4 && method==="GET") return readEvidence(repo,id,UUID.parse(extra));
  }
  if (root==="responses" && p.length===3 && method==="POST") {
    const id=UUID.parse(item);
    if (action==="rate") return success(await repo.run("rate",{id,...z.object({rating:z.number().int().min(1).max(5)}).parse(input)}));
    if (action==="report") return success(await repo.run("report-response",{id,...reason.parse(input)}));
  }
  if (root==="ai" && p.length===2 && method==="POST") {
    const member=(await snapshot(repo)).profile;
    if (!member) throw new Problem(401,"Sign in to continue.");
    if (item==="classify"||item==="refine-question") {
      const data=refineInput.parse(input);rejectUnsafe(data.text);
      const result=repo.demo?(await import("@/lib/domain")).classifyLocally(data.text,data.language):await classify(data.text,data.language,await normalizePhoto(data.image));
      return success(result);
    }
    if (item==="translate") {
      const data=z.object({text:z.string().trim().min(1).max(700),source:language,target:language}).parse(input);rejectUnsafe(data.text);
      return success(repo.demo?(await import("@/lib/domain")).translateFallback(data.text,data.source,data.target):await translate(data.text,data.source,data.target));
    }
    if (item==="synthesize") {
      const {questionId}=z.object({questionId:UUID}).parse(input);
      const q=await repo.run<Question>("question",{id:questionId});
      if (!repo.demo && q.status!=="synthesizing" && q.author_id!==repo.actor && member.role!=="admin") throw new Problem(403,"Only the author can refresh this answer.");
      return success(await answerFor(repo,questionId));
    }
    if (item==="analyze-evidence") {
      const {text,image}=z.object({text:z.string().max(700),image:z.string().max(1_200_000)}).parse(input);
      const parsed=(await normalizePhoto(image))!;
      return success(repo.demo?{context:"Image format validated in demo mode.",inconsistent:false}:await analyzeEvidence(parsed,text));
    }
  }
  if (root==="matching") {
    if (item==="dispatch" && p.length===2 && method==="POST") return success(await repo.run("dispatch",{id:z.object({questionId:UUID}).parse(input).questionId}));
    if (item==="requests" && p.length===2 && method==="GET") return success((await snapshot(repo)).assignments);
    if (item==="requests" && p.length===4 && method==="POST" && ["accept","decline"].includes(extra)) return success(await repo.run(extra,{id:UUID.parse(action)}));
  }
  if (root==="communities") {
    if (p.length===1 && method==="GET") return success((await snapshot(repo)).communities);
    if (p.length===1 && method==="POST") return success(await repo.run("create-community",community.parse(input)),201);
    if (p.length===2 && method==="GET") {
      const state=await snapshot(repo), c=state.communities.find(c=>c.id===item||c.slug===item);
      if (!c) throw new Problem(404,"Community not found.");
      return success({...c,locations:state.locations.filter(l=>l.community_id===c.id),questions:state.questions.filter(q=>q.community_id===c.id)});
    }
    if (p.length===3 && method==="POST" && ["join","leave","invite","announcement","moderator"].includes(action)) {
      const communityId=UUID.parse(item);
      if (action==="announcement") { const data=z.object({text:textInput,locationId:UUID}).parse(input);rejectUnsafe(data.text);return success(await repo.run(action,{communityId,...data})); }
      if (action==="moderator") return success(await repo.run(action,{communityId,...z.object({id:UUID,enabled:z.boolean()}).parse(input)}));
      return success(await repo.run(action,{id:communityId,communityId,...z.object({code:z.string().max(80).optional()}).parse(input)}));
    }
  }
  if (root==="locations") {
    if (p.length===1 && method==="GET") return success((await snapshot(repo)).locations);
    if (p.length===1 && method==="POST") return success(await repo.run("create-location",location.parse(input)),201);
    if (item==="nearby" && p.length===2 && method==="GET") {
      const query=coords.extend({radius:z.coerce.number().min(100).max(30000).default(5000)}).parse(Object.fromEntries(req.nextUrl.searchParams));
      return success(repo.demo?(await snapshot(repo)).locations.filter(l=>distanceKm(l,query)*1000<=query.radius):await repo.run("nearby",query));
    }
    if (p.length===3 && action==="save" && method==="POST") return success(await repo.run("save-location",{id:UUID.parse(item)}));
  }
  if (root==="presence") {
    if (p.length===1 && method==="DELETE") return success(await repo.run("presence-delete"));
    if (p.length===2 && item==="update" && method==="POST") return success(await repo.run("presence",coords.parse(input)));
  }
  if (root==="notifications") {
    if (p.length===1 && method==="GET") return success((await snapshot(repo)).notifications);
    if (p.length===2 && item==="read-all" && method==="POST") return success(await repo.run("notice-all"));
    if (p.length===2 && method==="PATCH") return success(await repo.run("notice",{id:UUID.parse(item)}));
  }
  if (root==="profile") {
    if (p.length===1 && method==="GET") return success((await snapshot(repo)).profile);
    if (p.length===1 && method==="PATCH") return success(await repo.run("profile",profile.parse(input)));
    if (p.length===2 && item==="achievements" && method==="GET") return success((await snapshot(repo)).achievements);
    if (p.length===2 && item==="activity" && method==="GET") {
      const state=await snapshot(repo);
      const data=await repo.run<Record<string,unknown>>("activity");
      return success({questions:state.questions.filter(q=>q.author_id===state.profile?.id),...data});
    }
    if (p.length===2 && item==="close" && method==="POST") return success(await closeAccount(repo,input));
    if (p.length===2 && item==="block" && method==="POST") return success(await repo.run("block",z.object({id:UUID,remove:z.boolean().default(false)}).parse(input)));
  }
  if (root==="leaderboard" && p.length===1 && method==="GET") return success((await snapshot(repo)).leaderboard);
  if (root==="admin") {
    if (repo.demo) throw new Problem(403,"Administrator access is restricted.");
    const state:Snapshot=await snapshot(repo);
    if (p.length===2 && item==="reports" && method==="GET" && (state.profile?.role==="admin"||state.communities.some(c=>c.can_moderate))) return success(state.reports);
    if (p.length===3 && item==="reports" && method==="PATCH") return success(await repo.run("moderate-report",{id:UUID.parse(action),...z.object({resolution:z.enum(["remove","dismiss","resolve"])}).parse(input)}));
    if (state.profile?.role!=="admin") throw new Problem(403,"Administrator access is required.");
    if (p.length===2 && item==="users" && method==="GET") return success(state.adminUsers);
    if (p.length===3 && item==="users" && method==="PATCH") return success(await repo.run("admin-user",{id:UUID.parse(action),...z.object({role:z.enum(["member","moderator","admin"]).optional(),suspended:z.boolean().optional()}).parse(input)}));
    if (p.length===2 && item==="communities" && method==="GET") return success(state.communities);
    if (p.length===2 && item==="analytics" && method==="GET") return success(await repo.run("admin-stats"));
    if (p.length===2 && item==="config" && method==="PATCH") return success(await repo.run("admin-config",z.object({
      radius:z.number().int().min(250).max(30000).optional(),limit:z.number().int().min(1).max(20).optional(),points:z.number().int().min(1).max(100).optional(),category:category.optional(),minutes:z.number().int().min(1).max(1440).optional()
    }).parse(input)));
  }
  if (root==="categories" && p.length===1 && method==="GET") return success(categories);
  throw new Problem(404,"Endpoint not found.");
}

type Context={params:Promise<{path:string[]}>};
async function route(req:NextRequest,context:Context) {
  try {return await handle(req,(await context.params).path);}
  catch(error) {
    if (error instanceof Problem) return NextResponse.json({error:{message:error.message,details:error.details}},{...options,status:error.status});
    if (error instanceof z.ZodError) return NextResponse.json({error:{message:error.issues[0]?.message??"Invalid request.",details:error.issues}},{...options,status:422});
    console.error("Human API request failed",error instanceof Error?error.name:"Unknown error");
    return NextResponse.json({error:{message:"The request could not be completed."}},{...options,status:500});
  }
}
export {route as GET,route as POST,route as PATCH,route as DELETE};
