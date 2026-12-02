import { categories, fallbackAnswer, iso, plusMinutes, type Category, type Community, type Language, type Observation, type Place, type Profile, type Question, type Report } from "./domain";

export const demoActor = demoId(100);
export function demoId(n: number) { return "00000000-0000-4000-8000-" + n.toString(16).padStart(12, "0"); }
const communitiesBase = [
  ["Pune College Campus", "campus", "A fictional campus network for everyday questions about classrooms, libraries, transport and student facilities.", "Campus"],
  ["Wakad Neighbourhood", "wakad", "A fictional neighbourhood sharing observations about markets, queues and commuting around Wakad.", "Neighbourhood"],
  ["Maharashtra Rural Community", "rural", "A fictional village network for public-service updates and local observations in Marathi.", "Village"]
];
const placeNames: [string, Category][] = [
  ["Central Library", "campus"], ["Campus Canteen", "crowds"], ["Computer Lab", "campus"], ["Main Gate Bus Stop", "transit"], ["Student Parking", "parking"], ["Campus Print Shop", "shops"], ["Sports Complex", "campus"], ["North Reading Room", "campus"], ["Student Bookstore", "stock"],
  ["Vegetable Market", "crowds"], ["Wakad Bus Stop", "transit"], ["Community Bank", "queues"], ["West Public Parking", "parking"], ["Public Health Centre", "queues"], ["Neighbourhood Grocery", "stock"], ["Wakad Main Road", "transit"], ["Community Hall", "announcements"],
  ["Village Water Point", "utilities"], ["Gram Panchayat Office", "queues"], ["Weekly Bazaar", "crowds"], ["Village Bus Shelter", "transit"], ["Public Clinic", "queues"], ["Water Tank Junction", "utilities"], ["Community Reading Room", "campus"], ["Cooperative Store", "shops"], ["Village Notice Board", "announcements"]
];
const prompts: [number, string, string, string, Language?][] = [
  [0,"Is there a free seat in the college library?","There are a few open seats on the first floor.","I can see about seven seats near the windows."],
  [1,"How crowded is the canteen right now?","Most tables are full, with a short queue.","The queue is moving and a couple of tables are free."],
  [3,"Has the campus bus arrived at the main gate?","The campus bus is at the gate.","The bus arrived a few minutes ago."],
  [9,"Is the vegetable market crowded right now?","It is busy near the entrance but easy to move inside.","Moderate crowd near the main vegetable stalls."],
  [4,"Is there parking near the campus entrance?","There are 4 open spots.","I counted 5 empty marked spots."],
  [2,"Is the computer lab open for students?","The lab is open.","Students are using the lab now."],
  [17,"गावात आज पाणी आले आहे का?","हो, पाणीपुरवठा सुरू झाला आहे.","मुख्य नळावर पाणी येत आहे.","mr"],
  [11,"What is the queue like at the bank?","About eight people are waiting.","The queue moved quickly while I was there."],
  [5,"Is the photocopy shop open?","The shop is open.","The counter is serving customers."],
  [15,"Is the main road clear right now?","Traffic is slow near the junction.","The road is open in both directions."],
  [19,"क्या साप्ताहिक बाज़ार में अभी भीड़ है?","बाज़ार में मध्यम भीड़ है।","मुख्य रास्ता खाली है।","hi"],
  [6,"Are badminton courts available?","One court is free.","The court closest to the entrance is open."],
  [8,"Is the new physics workbook in stock?","I saw a few copies at the counter.","The workbook was available when I checked."],
  [18,"ग्रामपंचायत कार्यालय आज उघडे आहे का?","कार्यालय उघडे आहे.","कार्यालयाच्या काउंटरवर काम सुरू आहे.","mr"],
  [12,"Are public parking bays still available?","The west row is full.","There are plenty of open marked spaces."],
  [24,"Is the village cooperative shop open?","The main counter is open.","The sign and open shutters indicate it is open."]
];
export const scenarios = {
  library: { label:"College library", place:0, question:prompts[0][1], language:"en", observations:[["There are 6 free seats on the first floor.","yes",6],["I counted 7 seats near the windows.","yes",7],["Several seats are available at the study tables.","yes",6]] },
  market: { label:"Local market", place:9, question:prompts[3][1], language:"en", observations:[["Moderate crowd at the main entrance.","note",null],["The interior aisles are easy to walk through.","note",null],["The vegetable stalls are busy, but the queue is moving.","note",null]] },
  rural: { label:"Marathi · Water supply", place:17, question:prompts[6][1], language:"mr", observations:[["हो, सकाळी पाणीपुरवठा सुरू झाला.","yes",null],["मुख्य नळावर पाणी येत आहे.","yes",null],["गावाच्या चौकात पाणी उपलब्ध आहे.","yes",null]] },
  conflict: { label:"Conflicting reports", place:12, question:"Are there free public parking spaces?", language:"en", observations:[["Yes, I can see 6 open bays on the west side.","yes",6],["No, every marked bay was full when I checked.","no",0]] },
  none: { label:"No response", place:21, question:"How long is the queue at the public clinic?", language:"en", observations:[] }
} as const;
export type Scenario = keyof typeof scenarios;
export const earnedBadges = [
  { name:"First Responder", description:"Received your first helpful rating.", icon:"zap" },
  { name:"Trusted Observer", description:"Made five contributions marked helpful.", icon:"shield" },
  { name:"Community Champion", description:"Made twenty contributions marked helpful.", icon:"award" }
];

export function seedDemo(now = Date.now()) {
  const communities: Community[] = communitiesBase.map(([name, slug, description, community_type], i) => ({
    id:demoId(i+1), name, slug, description, community_type, visibility:"public", member_count:[13,8,7][i], joined:i===0, can_moderate:false
  }));
  const places: Place[] = placeNames.map(([name, category], i) => {
    const cluster = i < 9 ? 0 : i < 17 ? 1 : 2;
    return { id:demoId(10+i), community_id:communities[cluster].id, name, category, address:["Pune campus area · fictional","Wakad area · fictional","Maharashtra village · fictional"][cluster],
      lat:[18.5282,18.600,18.685][cluster] + (i%3)*.0038, lng:[73.841,73.762,73.928][cluster]+(i%5)*.0032, verification_status:i%5!==0 };
  });
  const users: Profile[] = ["Demo explorer","Aarohi D.","Ishaan K.","Meera P.","Neel S.","Saanvi R.","Om V.","Anaya J.","Kabir T.","Ira B.","Vihaan M.","Riya N.","Reyansh L.","Mahi C.","Atharv W.","Gauri F.","Arya H.","Dev Z.","Tara U.","Aditya A.","Sai E."].map((name,i) => ({
    id:demoId(100+i),display_name:name,role:"member",preferred_language:i%5===0?"mr":"en",
    reputation_score:i===0?12:Math.max(13,96-i*4),contribution_points:i===0?30:Math.max(35,640-i*26),
    availability_status:i!==0,suspended:false,theme:"dark",notifications_enabled:true,presence_expires_at:null
  }));
  users[0].preferred_language = "en";
  const questions: Question[] = Array.from({length:42}, (_, i) => {
    const [placeIndex, text, first, second, language] = prompts[i%prompts.length];
    const place = places[placeIndex];
    const elapsed = i<7 ? (i+2)*52_000 : (10+i*7)*60_000;
    const at = iso(now-elapsed), expires = plusMinutes(at,categories[place.category].minutes);
    const id = demoId(1000+i);
    const responses: Observation[] = [first,second].map((response_text, j) => ({
      id:demoId(2000+i*4+j),question_id:id,response_text,language:language??"en",observation_time:iso(Date.parse(at)+j*2000),
      verdict:i===14?(j===0?"no":"yes"):"note"
    }));
    if ([5,8,13].includes(i)) responses.length=0;
    else if (i<10) responses.push({ ...responses[1], id:demoId(2000+i*4+2), response_text:i===0?"There are open seats in the upstairs reading room.":second });
    const q: Question = { id, author_id:i%8===0?demoActor:users[(i%20)+1].id, community_id:place.community_id, location_id:place.id,
      original_question:text, normalized_question:text.toLowerCase(), language:language??"en", category:place.category, urgency:"normal", status:Date.parse(expires)<now?"expired":responses.length?"answered":"open",
      expires_at:expires,created_at:at,updated_at:at,observations:responses,answer:null,saved:i===2,
      events:[{stage:"received",at},{stage:"classified",at},{stage:"located",at}, ...(responses.length?[{stage:"observation",at},{stage:"synthesized",at}] as const:[])] };
    q.answer=fallbackAnswer(q,responses);
    if (q.answer) { q.answer.method="simulation"; q.answer.limitations=["Fictional demonstration observations."]; }
    return q;
  });
  const reports: Report[] = [{id:demoId(4020),question_id:questions[7].id,reason:"Example of a reported stale observation",status:"open",created_at:iso(now-60_000)}];
  return { profile:users[0], users, communities, locations:places, questions, reports, savedLocations:[places[0].id],
    recentSearches:[] as string[], achievements:earnedBadges.slice(0,1),
    notifications:[
      {id:demoId(5000),notification_type:"answer_ready",title:"Library question answered",message:"Three fictional observers shared a campus update.",question_id:questions[0].id,read_at:null,created_at:iso(now-30_000)},
      {id:demoId(5001),notification_type:"achievement",title:"First Responder earned",message:"Your first helpful contribution earned a badge.",question_id:null,read_at:null,created_at:iso(now-60_000)}
    ] as import("./domain").Notice[]
  };
}
