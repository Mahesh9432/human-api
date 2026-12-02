import { advanceDemo, createDemoState, demoCommand, Problem, scenarioLocation, type Command, type DemoState } from "@/lib/demo-state";
import { classifyLocally, language, questionInput, responseInput, safety, textInput } from "@/lib/domain";

const storageKey="human-api-pages-demo";
function restore():DemoState {
  try {
    const saved=localStorage.getItem(storageKey);
    if(saved)return JSON.parse(saved) as DemoState;
  }catch{}
  return createDemoState();
}
const state=restore();
function handle(path:string, method:string, body:Command) {
  const run=(command:string,args:Command=body)=>demoCommand(state,command,args);
  const [resource,id,operation,item]=path.split("/").filter(Boolean);
  if(resource==="state"&&method==="GET") return run("snapshot");
  if(path==="/demo/reset"&&method==="POST") return run("reset");
  if(resource==="auth"&&method==="POST"&&(id==="guest"||id==="logout"))return run("auth",{action:id});
  if(resource==="ai"&&(id==="classify"||id==="refine-question")&&method==="POST"){
    const text=textInput.parse(body.text);
    const blocked=safety(text);
    if(blocked)throw new Problem(422,blocked);
    return classifyLocally(text,language.default("en").parse(body.language));
  }
  if(resource==="questions"){
    if(!id&&method==="POST"){
      const data=questionInput.parse(body);
      return run("create-question",{...data,locationId:data.locationId??(data.scenario?scenarioLocation(data.scenario):undefined)});
    }
    if(id&&!operation){
      if(method==="GET")return run("question",{id});
      if(method==="PATCH")return run("edit",{id,text:textInput.parse(body.text)});
      if(method==="DELETE")return run("delete",{id});
    }
    if(method==="POST"&&operation==="responses"){
      const data=responseInput.parse(body);
      const notes={yes:"Yes",no:"No",unsure:"Not sure",note:data.count!=null?"I counted "+data.count+".":"See attached photo."};
      return run("respond",{...data,id,text:data.text||notes[data.verdict]});
    }
    if(method==="POST"&&operation){
      const commands:Record<string,string>={verify:"verify",cancel:"cancel",save:"save-question",report:"report-question"};
      if(commands[operation]) return run(commands[operation],{...body,id});
    }
  }
  if(resource==="responses"&&method==="POST"){
    if(operation==="rate")return run("rate",{...body,id});
    if(operation==="report")return run("report-response",{...body,id});
  }
  if(resource==="profile"){
    if(!id&&method==="PATCH")return run("profile");
    if(id==="activity"&&method==="GET")return run("activity");
    if(id==="block"&&method==="POST")return run("block");
    if(id==="close"&&method==="POST"&&body.confirmation==="DELETE")return run("close-account");
  }
  if(resource==="presence"){
    if(id==="update"&&method==="POST")return run("presence");
    if(method==="DELETE")return run("presence-delete");
  }
  if(resource==="notifications"){
    if(id==="read-all"&&method==="POST")return run("notice-all");
    if(id&&method==="PATCH")return run("notice",{id});
  }
  if(resource==="matching"&&id==="requests"&&method==="POST"&&(item==="accept"||item==="decline"))return run(item,{id:operation});
  if(resource==="communities"&&method==="POST"){
    if(!id)return run("create-community");
    if(operation&&["join","leave","invite","announcement","moderator"].includes(operation))return run(operation,{...body,id,communityId:id});
  }
  if(resource==="locations"&&method==="POST"){
    if(!id)return run("create-location");
    if(operation==="save")return run("save-location",{id});
  }
  throw new Problem(404,"This action is unavailable in the browser demo.");
}

let persisted=JSON.stringify(state);
export async function api<T>(path:string,method="GET",body?:unknown):Promise<T> {
  advanceDemo(state);
  const data=handle(path,method,(body??{}) as Command);
  const serialized=JSON.stringify(state);
  if(serialized!==persisted){
    try{localStorage.setItem(storageKey,serialized);persisted=serialized;}catch{}
  }
  // Match a JSON API response and keep UI state independent of the store.
  return structuredClone(data) as T;
}
export function evidenceUrl(link:string) {
  const [, , , id, , observationId]=link.split("/");
  try {
    const data=demoCommand(state,"evidence-read",{id,observationId});
    if(typeof data!=="string"||!/^data:image\/(?:jpeg|png|webp);base64,/.test(data))return undefined;
    const [type,encoded]=data.split(",",2);
    const bytes=Uint8Array.from(atob(encoded),value=>value.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes],{type:type.slice(5,-7)}));
  }catch{return undefined;}
}
