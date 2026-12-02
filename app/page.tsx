import { Landing } from "@/components/landing";
import { liveMode } from "@/lib/backend";
export default function Home(){return <Landing demo={!liveMode}/>;}
