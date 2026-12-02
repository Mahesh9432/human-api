import assert from "node:assert/strict";
import { test } from "node:test";
import { canNotify, classificationSchema, classifyLocally, confidence, distanceKm, freshness, matchingScore, normalizeQuestion, questionSimilarity, rewardPoints, safety, translateFallback, type Observation } from "../lib/domain";
import { demoId, seedDemo } from "../lib/seed";

test("distance, eligibility, and scoring reflect opted-in local responders",()=>{
  assert(distanceKm({lat:18.52,lng:73.85},{lat:18.55,lng:73.85})<4);
  assert(matchingScore(1,45,2,5,0)>matchingScore(8,35,2,0,3));
  const eligible={available:true,member:true,blocked:false,notifications:2,quiet:false,distance:2};
  assert(canNotify(eligible));
  for(const forbidden of [{available:false},{member:false},{blocked:true},{quiet:true},{notifications:4},{distance:8}])assert(!canNotify({...eligible,...forbidden}));
});
test("availability windows distinguish fresh, aging, expired and unverified",()=>{
  const start="2026-01-01T10:00:00Z", expiry="2026-01-01T10:10:00Z";
  assert.equal(freshness(expiry,start,Date.parse("2026-01-01T10:03:00Z")),"Fresh");
  assert.equal(freshness(expiry,start,Date.parse("2026-01-01T10:07:00Z")),"Aging");
  assert.equal(freshness(expiry,start,Date.parse(expiry)),"Expired");
  assert.equal(freshness(expiry),"Unverified");
});
test("independent agreeing observations and contradictions affect confidence",()=>{
  const now=new Date().toISOString(),end=new Date(Date.now()+10*60_000).toISOString();
  const observation:Omit<Observation,"id">={question_id:demoId(5),response_text:"Several marked spaces were free.",observation_time:now,language:"en",verdict:"yes",count:6};
  const consistent=[1,2,3].map(i=>({...observation,id:demoId(i)}));
  assert.equal(confidence([],end).confidence_level,"Insufficient information");
  assert.equal(confidence(consistent.slice(0,1),end).confidence_level,"Low confidence");
  assert.equal(confidence(consistent,end).confidence_level,"High confidence");
  const inconsistent=[...consistent,{...observation,id:demoId(8),verdict:"no" as const,count:0,response_text:"The lot was full."}];
  const result=confidence(inconsistent,end);
  assert.equal(result.confidence_level,"Low confidence");
  assert(result.conflicting_observations.includes("The lot was full."));
});
test("classification validates language and rejects invalid model output",()=>{
  const result=classifyLocally("गावात आज पाणी आले आहे का?");
  assert.equal(result.detectedLanguage,"mr");
  assert.equal(result.category,"utilities");
  assert(classificationSchema.safeParse(result).success);
  assert(!classificationSchema.safeParse({...result,freshnessMinutes:0}).success);
  assert.equal(normalizeQuestion("  Library, WHERE? "), "library where");
  assert(questionSimilarity("Any free seats in the library?","Free seats in the library?")>.8);
});
test("safety rejects private tracking and directs emergencies to official assistance",()=>{
  for(const text of ["Where is my ex right now?","Track Alex Smith right now","where is rahul right now","What is her private address?","कहाँ रहती है?"])assert(safety(text),text);
  assert.match(safety("There is an immediate danger")||"",/112/);
  assert.equal(safety("Where is Central Library?"),null);
  assert.equal(safety("Is there parking at the market?"),null);
  assert.equal(safety("Where is the campus bus right now?"),null);
});
test("translation fallback preserves unsupported text and labels known translations",()=>{
  const input="Has water arrived in the village today?";
  assert.equal(translateFallback(input,"en","mr").translation,"गावात आज पाणी आले आहे का?");
  assert.deepEqual(translateFallback("Uncatalogued phrase","en","hi"),{translation:"Uncatalogued phrase",translated:false});
});
test("contributions reward helpfulness and seeded volumes meet the brief",()=>{
  assert.equal(rewardPoints(false,true,true),0);
  assert(rewardPoints(true,true,true)>rewardPoints(true,false,false));
  const s=seedDemo();
  assert(s.users.length>=20 && s.communities.length>=3 && s.locations.length>=25 && s.questions.length>=40);
  assert(s.questions.flatMap(q=>q.observations).length>=80);
  assert(s.questions.every(q=>!q.answer||q.answer.method==="simulation"));
});
