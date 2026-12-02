import { createHash, randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { demoCommand, demoCookie, demoTransaction, Problem, signDemo, verifyDemo, type Command } from "./demo-store";
import type { Question, Snapshot } from "./domain";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const validUrl = url ? /^https?:\/\/[^/\s]+\/?$/.test(url) : false;
export const liveMode = process.env.NEXT_PUBLIC_DEMO_MODE === "false" && validUrl && !!anon && !!service;
export const liveMisconfigured = process.env.NEXT_PUBLIC_DEMO_MODE === "false" && !liveMode;
export const evidenceBucket = "human-api-evidence";

export async function authClient() {
  if (!url || !anon) throw new Problem(503,"Authentication is unavailable.");
  const jar = await cookies();
  return createServerClient(url,anon,{cookies:{
    getAll:()=>jar.getAll(),
    setAll: items=>{ try { for (const {name,value,options} of items) jar.set(name,value,options); } catch { /* Server renders cannot mutate cookies. API requests handle refresh. */ } }
  }});
}
export function privateClient() {
  if (!liveMode || !url || !service) throw new Problem(503,"The live backend is unavailable.");
  return createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
}
export async function liveUser() {
  if (!liveMode) return null;
  const c=await authClient();
  const {data}=await c.auth.getUser();
  return data.user?.id??null;
}
export async function demoSession() {
  const jar=await cookies();
  const found=verifyDemo(jar.get(demoCookie)?.value);
  if (found) return found;
  const id=randomUUID();
  jar.set(demoCookie,signDemo(id),{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production" && process.env.NEXT_PUBLIC_APP_URL?.startsWith("https:"),path:"/",maxAge:60*60*24*7});
  return id;
}
export async function rpc<T>(name: string, args: Record<string,unknown> = {}) {
  const {data,error}=await privateClient().rpc(name,args);
  if (error) {
    const status=/^PT(\d{3})$/.exec(error.code)?.[1];
    if (!status) console.error("Supabase operation failed",name,error.code);
    throw new Problem(status?Number(status):500,status?error.message:"The backend could not complete the request.");
  }
  return data as T;
}
export async function repository() {
  if (!liveMode) {
    const id=await demoSession();
    return { demo:true, key:id, actor:null,
      run:<T>(op:string,a:Command={})=>demoTransaction(id,s=>demoCommand(s,op,a) as T) };
  }
  const actor=await liveUser();
  if (!actor) throw new Problem(401,"Sign in to continue.");
  return { demo:false, key:actor, actor,
    run:<T>(op:string,a:Command={})=>rpc<T>("human_command",{me:actor,op,a}) };
}
export type Repository=Awaited<ReturnType<typeof repository>>;
export type LiveSource=Question & {version:number;reputations:number[];freshness_minutes:number};
export const snapshot = (repo: Repository) => repo.run<Snapshot>("snapshot");
const buckets = new Map<string,{remaining:number;until:number}>();
export async function limit(key:string, max:number, seconds=60) {
  const hashed=createHash("sha256").update(key).digest("hex");
  if (liveMode) {
    if (!await rpc<boolean>("human_rate",{bucket_key:hashed,maximum:max,seconds})) throw new Problem(429,"Too many requests. Try again shortly.");
    return;
  }
  const now=Date.now();
  if (buckets.size>=3000) {
    for (const [k,value] of buckets) if (value.until<now) buckets.delete(k);
    if (buckets.size>=10000) throw new Problem(429,"Too many requests. Try again shortly.");
  }
  const bucket=buckets.get(hashed);
  if (!bucket || bucket.until<now) buckets.set(hashed,{remaining:max-1,until:now+seconds*1000});
  else if (bucket.remaining<=0) throw new Problem(429,"Too many requests. Try again shortly.");
  else bucket.remaining--;
}
