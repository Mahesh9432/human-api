"use client";
import Link from "next/link";
import { Radio, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { api, ErrorText } from "./client";
import { Brand, ModeBadge } from "./brand";
import { NetworkMap } from "./network";
import { languages } from "@/lib/domain";

type Props={view:"login"|"register"|"onboarding";demo:boolean;google:boolean};
export function AuthPage(props:Props) {return <Suspense fallback={<main className="loading-screen">Loading…</main>}><Form {...props}/></Suspense>;}
function Form({view,demo,google}:Props) {
  const router=useRouter(), params=useSearchParams();
  const [error,setError]=useState(params.has("error")?"The confirmation link could not be verified.":"");
  const [notice,setNotice]=useState("");
  const [pending,setPending]=useState(false);
  const register=view==="register", onboarding=view==="onboarding";
  const target=params.get("next");
  const next=target?.startsWith("/app")&&!target.startsWith("//")?target:"/app";
  const title=onboarding?"Make Human API yours":register?"Create your account":"Welcome back";
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError("");setPending(true);
    const data=Object.fromEntries(new FormData(e.currentTarget));
    try{
      if(onboarding){await api("/profile","PATCH",data);router.push("/app");return;}
      const result=await api<{confirmation?:boolean}>("/auth/"+view,"POST",data);
      if(result.confirmation){setNotice("Check your email to confirm your account.");return;}
      router.push(register?"/onboarding":next);router.refresh();
    }catch(e){setError((e as Error).message);}finally{setPending(false);}
  }
  const external=async(action:"guest"|"google")=>{
    try {
      const result=await api<{url?:string}>("/auth/"+action,"POST",{});
      if(result.url) window.location.assign(result.url);else router.push(next);
    }catch(e){setError((e as Error).message);}
  };
  return <div className="auth-page"><header className="shell auth-header"><Brand/>{demo&&<ModeBadge/>}</header>
    <main className="shell auth-main"><section className="panel auth-panel">
      <span className="tile-icon violet"><Radio size={20}/></span><h1>{title}</h1>
      <p>{onboarding?"Choose a display name and preferred language.":register?"Join your community and start asking about public places.":"Sign in to ask, observe, and save public place updates."}</p>
      {demo&&!onboarding&&<p className="input-note"><ShieldCheck size={15}/> Use fictional credentials for this local demo.</p>}
      <form className="stack-form" onSubmit={submit}>
        {register&&<label>Display name<input name="name" required minLength={2} maxLength={70} autoComplete="nickname"/></label>}
        {onboarding?<><label>Display name<input name="display_name" required minLength={2} maxLength={70}/></label><label>Preferred language<select name="preferred_language">{Object.entries(languages).map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label></>:<>
          <label>Email<input type="email" name="email" required autoComplete="email"/></label>
          <label>Password<input type="password" name="password" required minLength={8} maxLength={100} autoComplete={register?"new-password":"current-password"}/></label>
        </>}
        <ErrorText message={error}/>{notice&&<p role="status" className="notice">{notice}</p>}
        <button className="button button-primary" disabled={pending}>{pending?"Please wait…":onboarding?"Continue":register?"Create account":"Sign in"}</button>
      </form>
      {google&&!onboarding&&<button className="button button-neutral full-width" onClick={()=>void external("google")}>Continue with Google</button>}
      {demo&&!onboarding&&<button className="button button-neutral full-width" onClick={()=>void external("guest")}>Continue as demo guest</button>}
      {!onboarding&&<p className="auth-switch">{register?"Already registered?":"New to Human API?"} <Link href={register?"/login":"/register"}>{register?"Sign in":"Create an account"}</Link></p>}
    </section><NetworkMap compact/></main>
  </div>;
}
