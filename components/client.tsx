"use client";
import { createBrowserClient } from "@supabase/ssr";
import { CircleAlert, Mic, MicOff, Moon, Sun, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { locales, type Language, type Snapshot } from "@/lib/domain";

export async function api<T>(path:string, method="GET", data?:unknown):Promise<T> {
  const response=await fetch("/api"+path,{method,cache:"no-store",...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})});
  const result=await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error?.message??"The request failed."),{status:response.status,details:result.error?.details});
  return result.data as T;
}
export function useSnapshot(fast=false) {
  const [state,setState]=useState<Snapshot|null>(null);
  const [error,setError]=useState("");
  const [loaded,setLoaded]=useState(false);
  const refresh=useCallback(async()=>{
    try { const next=await api<Snapshot>("/state");setState(next);setError(""); }
    catch (e) {setError((e as Error).message);}
    finally {setLoaded(true);}
  },[]);
  useEffect(()=>{ const timer=setTimeout(()=>void refresh(),0);return ()=>clearTimeout(timer); },[refresh]);
  useEffect(()=>{
    if(!state) return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const interval=setInterval(()=>{if(document.visibilityState==="visible") void refresh();},state.demo?(fast?650:8000):30_000);
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (state.demo || !url || !key || !state.profile) return ()=>clearInterval(interval);
    const client=createBrowserClient(url,key);
    const channel=client.channel("human-api-activity").on("postgres_changes",{event:"INSERT",schema:"public",table:"activity_signals"},()=>{
      clearTimeout(timer);
      timer=setTimeout(()=>void refresh(),220);
    }).subscribe();
    return ()=>{clearInterval(interval);clearTimeout(timer);void client.removeChannel(channel);};
  },[state?.demo,state?.profile?.id,fast,refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  return {state,error,loaded,refresh};
}
export function setTheme(type:"dark"|"light") {
  document.documentElement.dataset.theme=type;
  localStorage.setItem("human-api-theme",type);
}
export function ThemeInit() {
  useEffect(()=>{
    setTheme(localStorage.getItem("human-api-theme")==="light"?"light":"dark");
    if ("serviceWorker" in navigator && process.env.NODE_ENV==="production") void navigator.serviceWorker.register("/service-worker.js").catch(()=>{});
  },[]);
  return null;
}
export function ThemeButton({save}:{save?:(theme:"dark"|"light")=>void}) {
  const [theme,set]=useState<"dark"|"light">("dark");
  useEffect(()=>{
    const read=()=>set(document.documentElement.dataset.theme==="light"?"light":"dark");
    const observer=new MutationObserver(read);observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
    const timer=setTimeout(read,0);
    return()=>{clearTimeout(timer);observer.disconnect();};
  },[]);
  return <button className="icon-button" type="button" aria-label={theme==="dark"?"Switch to light theme":"Switch to dark theme"} title={theme==="dark"?"Light theme":"Dark theme"} onClick={()=>{
    const next=theme==="dark"?"light":"dark";set(next);setTheme(next);save?.(next);
  }}>{theme==="dark"?<Sun size={17}/>:<Moon size={17}/>}</button>;
}
type SpeechInput={
  lang:string;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;
  onend:(()=>void)|null;onerror:(()=>void)|null;start:()=>void;stop:()=>void
};
export function VoiceButton({language,onText,onError}:{language:Language;onText:(text:string)=>void;onError:(text:string)=>void}) {
  const [listening,setListening]=useState<SpeechInput|null>(null);
  return <button className="icon-button" type="button" title={listening?"Stop voice input":"Use voice input"} aria-label={listening?"Stop voice input":"Use voice input"} onClick={()=>{
    if(listening){listening.stop();setListening(null);return;}
    const browser=window as Window&{SpeechRecognition?:new()=>SpeechInput;webkitSpeechRecognition?:new()=>SpeechInput};
    const Speech=browser.SpeechRecognition||browser.webkitSpeechRecognition;
    if(!Speech){onError("Voice input is unavailable in this browser. You can type your question.");return;}
    try {
      const engine=new Speech();engine.lang=locales[language];engine.onresult=e=>onText(e.results[0][0].transcript);
      engine.onend=()=>setListening(null);engine.onerror=()=>{setListening(null);onError("Voice input is unavailable. Check microphone permission or type your question.");};
      engine.start();setListening(engine);
    } catch {onError("Voice input is unavailable. You can still type your question.");}
  }}>{listening?<MicOff size={19}/>:<Mic size={19}/>}</button>;
}
export function SpeakButton({text,language}:{text:string;language:Language}) {
  return <button className="icon-button" aria-label="Read answer aloud" title="Read answer aloud" onClick={()=>{
    if("speechSynthesis" in window){speechSynthesis.cancel();const line=new SpeechSynthesisUtterance(text);line.lang=locales[language];speechSynthesis.speak(line);}
  }}><Volume2 size={17}/></button>;
}
export function ErrorText({message}:{message:string}) {
  return message?<div className="error-message" role="alert"><CircleAlert size={16}/>{message}</div>:null;
}
export async function compressPhoto(file:File):Promise<string> {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12_000_000) throw new Error("Choose a JPEG, PNG, or WebP photo under 12 MB.");
  const bitmap=await createImageBitmap(file);
  try {
    const size=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*size));canvas.height=Math.max(1,Math.round(bitmap.height*size));
    const context=canvas.getContext("2d",{alpha:false});
    if(!context) throw new Error("This browser could not process the photo.");
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const result=canvas.toDataURL("image/jpeg",.72);
    if(result.length>1_060_000) throw new Error("The processed photo is too large. Choose a smaller photo.");
    return result;
  }finally{bitmap.close();}
}

export function useDeviceNotices(state:Snapshot|null) {
  const delivered=useRef({seen:new Set<string>(),ready:false});
  useEffect(()=>{
    if (!state || !("Notification" in window)) return;
    const {seen,ready}=delivered.current;
    const current=state.notifications.filter(n=>!seen.has(n.id));
    for (const n of current) seen.add(n.id);
    if (ready && localStorage.getItem("human-api-device-notices")==="yes" && Notification.permission==="granted") {
      for (const n of current) if (!n.read_at) {
        const title="Human API";
        const body=n.title;
        if ("serviceWorker" in navigator) void navigator.serviceWorker.getRegistration().then(registration=>{
          if (registration) return registration.showNotification(title,{body,tag:n.id,icon:"/icons/icon-192.png",data:{route:n.question_id?`/app/questions/${n.question_id}`:"/app/notifications"}});
          new Notification(title,{body,tag:n.id});
        }).catch(()=>{});
        else { try {new Notification(title,{body,tag:n.id});} catch {} }
      }
    }
    delivered.current.ready=true;
  },[state]);
}
