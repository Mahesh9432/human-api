import Link from "next/link";
import { MapPin, Network } from "lucide-react";

export function Brand({href="/"}:{href?:string}) {
  return <Link className="brand" href={href} aria-label="Human API home">
    <span className="brand-mark"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="34" height="34" fill="none" aria-hidden="true"><g stroke="currentColor" strokeWidth="2.6"><circle cx="20" cy="20" r="16"/><path d="M5 25Q12 10 20 22T35 15M20 22v14"/></g><g fill="currentColor"><circle cx="14" cy="12" r="3"/><circle cx="27" cy="16" r="3"/></g></svg></span><span>human</span>
  </Link>;
}
export function ModeBadge({demo=true}:{demo?:boolean}) {
  return <span className={`mode-badge ${demo?"":"real"}`}><span/>{demo?"Demo mode":"Live network"}</span>;
}
export function PlaceLabel({children}:{children:React.ReactNode}) {
  return <span className="place-label"><MapPin size={14}/>{children}</span>;
}
export function NetworkIcon() {return <Network size={18}/>;}
