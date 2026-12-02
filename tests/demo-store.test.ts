import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { demoCommand, demoTransaction, Problem, scenarioLocation, signDemo, verifyDemo } from "../lib/demo-store";
import type { Question, Snapshot } from "../lib/domain";
import { demoId, scenarios } from "../lib/seed";

const run=<T>(session:string,op:string,input:Record<string,unknown>={})=>demoTransaction(session,s=>demoCommand(s,op,input) as T);
test("demo question creation is isolated, deduplicated, authorized, and tied to events",async()=>{
  const one=randomUUID(),two=randomUUID();
  assert.equal(verifyDemo(signDemo(one)),one);
  assert.equal(verifyDemo(signDemo(one).replace(one,two)),null);
  const text="Is the makerspace accepting visitors this afternoon?";
  const made=await run<{question:Question;reused:boolean}>(one,"create-question",{text,language:"en",locationId:demoId(12)});
  assert(!made.reused);
  assert.deepEqual(made.question.events.map(e=>e.stage),["received","classified","located"]);
  const snapshot=await run<Snapshot>(two,"snapshot");
  assert(!snapshot.questions.some(q=>q.id===made.question.id));
  await assert.rejects(()=>run(one,"respond",{id:made.question.id,text:"Yes",verdict:"yes",language:"en"}),{status:403});
  await assert.rejects(()=>run(one,"create-question",{text:"Where is my ex right now?",language:"en",locationId:demoId(10)}),{status:422});
  const reused=await run<{question:Question;reused:boolean}>(one,"create-question",{text:scenarios.library.question,language:"en",locationId:scenarioLocation("library")});
  assert(reused.reused);
});
test("available demo member accepts an assignment and submits one grounded observation",async()=>{
  const session=randomUUID();
  await run(session,"profile",{availability_status:true,quiet_hours:null});
  const state=await run<Snapshot>(session,"snapshot");
  const request=state.assignments.find(a=>a.assignment_status==="pending");
  assert(request);
  await run(session,"accept",{id:request.id});
  const q=await run<Question>(session,"respond",{id:request.question_id,text:"I can see 8 available stations.",verdict:"yes",count:8,language:"en"});
  assert.equal(q.status,"answered");
  assert(q.answer?.source_response_ids.includes(q.observations[0].id));
  assert.match(q.answer?.answer_text??"",/8 available stations/);
  await assert.rejects(()=>run(session,"respond",{id:q.id,text:"Again",verdict:"yes",language:"en"}),{status:409});
});
test("joining, presence, and account authorization enforce state",async()=>{
  const session=randomUUID();
  await run(session,"join",{id:demoId(2)});
  assert((await run<Snapshot>(session,"snapshot")).communities.find(c=>c.id===demoId(2))?.joined);
  await assert.rejects(()=>run(session,"presence",{lat:18.50,lng:73.85}),{status:409});
  await run(session,"profile",{availability_status:true});
  await run(session,"presence",{lat:18.50,lng:73.85});
  assert((await run<Snapshot>(session,"snapshot")).profile?.presence_expires_at);
  await run(session,"profile",{availability_status:false});
  assert.equal((await run<Snapshot>(session,"snapshot")).profile?.presence_expires_at,null);
  await run(session,"auth",{action:"logout"});
  await assert.rejects(()=>run(session,"create-community",{name:"Unauthorized"}),(e:unknown)=>e instanceof Problem&&e.status===401);
});
