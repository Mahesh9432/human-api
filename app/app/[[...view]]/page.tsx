import { notFound, redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { liveMode, liveUser } from "@/lib/backend";
const routes=["","explore","map","ask","questions","respond","communities","leaderboard","activity","saved","notifications","profile","settings"];
export default async function WorkspacePage({params,searchParams}:{params:Promise<{view?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const [view="",id,...extra]=(await params).view??[];
  if (!routes.includes(view)||extra.length||(view==="questions"&&!id)||(id&&!["questions","communities","settings"].includes(view))||(view==="settings"&&id&&id!=="privacy")) notFound();
  const raw=await searchParams;
  const query=Object.fromEntries(Object.entries(raw).map(([key,value])=>[key,Array.isArray(value)?value[0]:value]));
  if (liveMode&&!await liveUser()) redirect("/login?next="+encodeURIComponent("/app"+(view?"/"+view:"")+(id?"/"+id:"")+(query.q?"?q="+encodeURIComponent(query.q):"")));
  return <Workspace key={view+id} view={view} id={id} query={query} demo={!liveMode}/>;
}
