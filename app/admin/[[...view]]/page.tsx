import { notFound,redirect } from "next/navigation";
import { AdminDenied,AdminPanel } from "@/components/admin";
import { liveMode,liveUser,repository,snapshot } from "@/lib/backend";
export default async function Admin({params}:{params:Promise<{view?:string[]}>}){
  const [view="",...more]=(await params).view??[];
  if(more.length||!["","users","reports","communities","analytics"].includes(view))notFound();
  if(!liveMode)return <AdminDenied/>;
  if(!await liveUser())redirect("/login");
  const state=await snapshot(await repository());
  const full=state.profile?.role==="admin";
  if(!full&&!(view==="reports"&&state.communities.some(c=>c.can_moderate)))return <AdminDenied/>;
  return <AdminPanel view={view} full={full}/>;
}
