import { lazy, Suspense, useSyncExternalStore, type AnchorHTMLAttributes, type ComponentType } from "react";
import { evidenceUrl } from "./transport";

function subscribe(listener:()=>void) {
  window.addEventListener("hashchange",listener);
  return ()=>window.removeEventListener("hashchange",listener);
}
export function usePageHash() {
  return useSyncExternalStore(subscribe,()=>window.location.hash);
}
function hashHref(href:string) {
  if(href.startsWith("/#"))return href.slice(1);
  if(href.startsWith("/"))return "#"+href;
  return href;
}
export function useRouter() {
  return {
    push(href:string){location.hash=hashHref(href);},
    refresh(){location.reload();}
  };
}
export default function Link({href="",onClick,...props}:AnchorHTMLAttributes<HTMLAnchorElement>) {
  const evidence=href.startsWith("/api/questions/");
  return <a {...props} href={evidence?"#evidence":hashHref(href)} onClick={event=>{
    onClick?.(event);
    if(evidence&&!event.defaultPrevented){
      event.preventDefault();
      const url=evidenceUrl(href);
      if(!url) return;
      window.open(url,"_blank","noopener,noreferrer");
      setTimeout(()=>URL.revokeObjectURL(url),60_000);
    }
  }}/>;
}
export function loadComponent<P extends object>(loader:()=>Promise<{default:ComponentType<P>}>,options:{loading?:ComponentType;ssr?:boolean}={}) {
  const Loaded=lazy(loader);
  const Loading=options.loading;
  return function Deferred(props:P) {
    return <Suspense fallback={Loading?<Loading/>:null}><Loaded {...props}/></Suspense>;
  };
}
