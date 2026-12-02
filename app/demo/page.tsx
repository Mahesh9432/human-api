import { LiveDemo } from "@/components/demo";
import { liveMode } from "@/lib/backend";
export default function DemoPage(){return <LiveDemo available={!liveMode}/>;}
