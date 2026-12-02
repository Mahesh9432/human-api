import { createBrowserClient } from "@supabase/ssr";

export function subscribeToActivity(onChange:()=>void) {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return;
  const client=createBrowserClient(url,key);
  const channel=client.channel("human-api-activity").on("postgres_changes",{event:"INSERT",schema:"public",table:"activity_signals"},onChange).subscribe();
  return ()=>{void client.removeChannel(channel);};
}
