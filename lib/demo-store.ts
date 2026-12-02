import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { advanceDemo, createDemoState, demoCommand as runDemoCommand, Problem, type Command, type DemoState } from "./demo-state";
export { Problem, scenarioLocation, demoNoticeWeight, type Command } from "./demo-state";

export const demoCookie = "human_api_demo";
const secret = process.env.DEMO_SESSION_SECRET || randomBytes(32).toString("hex");
const directory = process.env.DEMO_DATA_DIR || join(tmpdir(),"human-api-demo");
const locks = new Map<string,Promise<unknown>>();
export function signDemo(id: string) { return `${id}.${createHmac("sha256",secret).update(id).digest("hex")}`; }
export function verifyDemo(cookie?: string) {
  if (!cookie || !/^[\da-f-]{36}\.[\da-f]{64}$/i.test(cookie)) return null;
  const id = cookie.split(".")[0];
  return timingSafeEqual(Buffer.from(cookie),Buffer.from(signDemo(id))) ? id : null;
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
      s=createDemoState();
    }
    const original=JSON.stringify(s);
    advanceDemo(s);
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
const hashPassword = (password: string, salt: string) => scryptSync(password,salt,48).toString("hex");

export function demoCommand(s: DemoState, op: string, a: Command = {}): unknown {
  if (op==="auth" && (a.action==="register" || a.action==="login")) {
    const {action,email,password,name}=a as {action:string;email:string;password:string;name?:string};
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
  return runDemoCommand(s,op,a);
}
