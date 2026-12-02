import Link from "next/link";
import { AudioLines, MapPin, Network } from "lucide-react";

export function Brand({href="/"}:{href?:string}) {
  return <Link className="brand" href={href} aria-label="Human API home">
    <span className="brand-mark"><AudioLines size={22} strokeWidth={2.5}/></span><span>Human<span>API</span></span>
  </Link>;
}
export function ModeBadge({demo=true}:{demo?:boolean}) {
  return <span className={`mode-badge ${demo?"":"real"}`}><span/>{demo?"Demo mode":"Live network"}</span>;
}
export function PlaceLabel({children}:{children:React.ReactNode}) {
  return <span className="place-label"><MapPin size={14}/>{children}</span>;
}
export function NetworkIcon() {return <Network size={18}/>;}
