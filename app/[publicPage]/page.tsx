import { notFound,redirect } from "next/navigation";
import { AuthPage } from "@/components/auth";
import { PublicInfo } from "@/components/landing";
import { liveMode,liveUser } from "@/lib/backend";

const info=["about","privacy","terms","help"] as const;
export default async function PublicPage({params}:{params:Promise<{publicPage:string}>}) {
  const {publicPage}=await params;
  if (publicPage==="login"||publicPage==="register"||publicPage==="onboarding") {
    if (liveMode&&publicPage==="onboarding"&&!await liveUser()) redirect("/login");
    return <AuthPage view={publicPage} demo={!liveMode} google={liveMode&&process.env.NEXT_PUBLIC_GOOGLE_OAUTH==="true"}/>;
  }
  if (info.includes(publicPage as typeof info[number])) return <PublicInfo page={publicPage as typeof info[number]} demo={!liveMode}/>;
  notFound();
}
