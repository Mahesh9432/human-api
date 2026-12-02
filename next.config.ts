import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    const scripts = process.env.NODE_ENV === "development" ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self' 'unsafe-inline'";
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseOrigins = supabase && /^https?:\/\/[^/\s]+\/?$/.test(supabase) ? `${supabase} ${supabase.replace(/^http/, "ws")}` : "";
    const tile = process.env.NEXT_PUBLIC_MAP_TILE_URL?.match(/^https:\/\/[^/{}\s]+/)?.[0] ?? "";
    return [{ source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: `default-src 'self'; script-src ${scripts}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org ${tile}; connect-src 'self' ${supabaseOrigins}; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; worker-src 'self' blob:` },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "geolocation=(self), camera=()" }
    ] }];
  }
};
export default config;
