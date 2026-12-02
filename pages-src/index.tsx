import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LiveDemo } from "@/components/demo";
import { Landing, PublicInfo, PublicNav } from "@/components/landing";
import { setTheme } from "@/components/client";
import { api } from "./transport";
import Link,{usePageHash,useRouter} from "./router";
import "@fontsource-variable/geist";
import "leaflet/dist/leaflet.css";
import "../app/globals.css";

const Workspace=lazy(()=>import("@/components/workspace").then(module=>({default:module.Workspace})));
const publicPages=["about","privacy","terms","help"] as const;
const workspacePages=["","explore","map","ask","questions","respond","communities","leaderboard","activity","saved","notifications","profile","settings"];
function DemoAccess({destination}:{destination:string|null}) {
  const router=useRouter(),[error,setError]=useState("");
  async function enter(){
    try {
      await api("/auth/guest","POST",{});
      router.push(destination?.startsWith("/app")?destination:"/app");
    }catch{setError("The demo workspace could not be opened. Please try again.");}
  }
  return <><PublicNav demo/><main className="shell public-content">
    <h1>Explore Human API</h1>
    <p className="page-lead">Open the demo workspace and try the tools with fictional community data. Your demo changes are saved in this browser.</p>
    {error&&<p className="error-message" role="alert">{error}</p>}
    <div className="inline-actions" style={{marginTop:18}}><button className="button button-primary" onClick={()=>void enter()}>Enter demo workspace</button><Link className="button button-neutral" href="/demo">Run a scenario</Link></div>
  </main></>;
}
function Site(){
  const hash=usePageHash();
  const location=new URL(hash.startsWith("#/")?hash.slice(1):"/","https://demo.invalid");
  const [section,view="",id]=location.pathname.split("/").filter(Boolean);
  useLayoutEffect(()=>{
    if (hash&&!hash.startsWith("#/")) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({top:0,behavior:"instant"});
  },[hash]);
  if(section==="demo")return <LiveDemo available/>;
  if(section==="app"&&workspacePages.includes(view)){
    const query=Object.fromEntries(location.searchParams);
    return <Suspense fallback={<main className="loading-screen"><div className="skeleton" aria-label="Loading workspace"/></main>}><Workspace key={location.pathname+location.search} view={view} id={id} query={query} demo/></Suspense>;
  }
  if(publicPages.includes(section as typeof publicPages[number]))return <PublicInfo page={section as typeof publicPages[number]} demo/>;
  if(section==="login"||section==="register")return <DemoAccess destination={location.searchParams.get("next")}/>;
  if(!section)return <Landing demo/>;
  return <><PublicNav demo/><main className="shell public-content"><h1>Page unavailable</h1><p className="page-lead">Return to the interactive Human API demo.</p><Link href="/demo" className="button button-primary">Open demo</Link></main></>;
}

setTheme(localStorage.getItem("human-api-theme")==="light"?"light":"dark");
createRoot(document.getElementById("root")!).render(<Site/>);
