import { NextRequest, NextResponse } from "next/server";
import { authClient, liveMode } from "@/lib/backend";
export async function GET(request:NextRequest) {
  const code=request.nextUrl.searchParams.get("code");
  if (code&&liveMode) {
    const supabase=await authClient();
    const {error}=await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/onboarding",process.env.NEXT_PUBLIC_APP_URL||request.nextUrl.origin));
  }
  return NextResponse.redirect(new URL("/login?error=confirmation",process.env.NEXT_PUBLIC_APP_URL||request.nextUrl.origin));
}
