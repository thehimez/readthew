import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { performance } from "node:perf_hooks";
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key || !secret) return response;
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0];
  const pathname = request.nextUrl.pathname;
  const publicRead = request.method === "GET" &&
    (pathname === "/" || pathname === "/discover" || pathname === "/comparisons" || pathname === "/breakdowns" || pathname === "/perspectives" || pathname === "/companies");
  // Keep edge throttling active for all requests. Only skip auth refresh for
  // public reads whose output contains no user-specific data.
  // A Vercel Firewall rate-limit rule can replace this synchronous DB check
  // after it is explicitly enabled and verified for the deployment. Keep the
  // database limiter as the default and fail closed when the flag is absent.
  const firewallOwnsPublicRateLimit = process.env.VERCEL_FIREWALL_PUBLIC_RATE_LIMIT === "1" && publicRead;
  if (process.env.VERCEL && ip && !firewallOwnsPublicRateLimit) {
    const throttleStarted = performance.now();
    const k = createHmac("sha256", secret)
      .update(new Date().toISOString().slice(0, 10) + ":" + ip)
      .digest("hex");
    const db = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await db.rpc("throttle", { k, maximum: 180 });
    if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "ip_throttle", duration_ms: Math.round((performance.now() - throttleStarted) * 10) / 10, limited: data === false, public: publicRead }));
    if (data === false)
      return new NextResponse("Too many requests", {
        status: 429,
        headers: { "Retry-After": "60" },
      });
  }
  if (
    !publicRead &&
    request.cookies.getAll().some((c) => c.name.startsWith("sb-")) &&
    !request.nextUrl.pathname.startsWith("/auth/")
  ) {
    const auth = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => {
          for (const i of items) request.cookies.set(i.name, i.value);
          response = NextResponse.next({ request });
          for (const i of items)
            response.cookies.set(i.name, i.value, i.options);
        },
      },
    });
    await auth.auth.getUser();
  }
  if (!publicRead) response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
