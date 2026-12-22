import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { notFound } from "next/navigation";
import { performance } from "node:perf_hooks";
import { unstable_cache } from "next/cache";
export const base = process.env.NEXT_PUBLIC_SITE_URL || "https://readthew.com";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const localLogin =
  process.env.NODE_ENV === "development" &&
  process.env.W_LOCAL_LOGIN === "1" &&
  url === "http://127.0.0.1:54321" &&
  /^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(base);
export const sample =
  (process.env.W_TEST_FIXTURES === "1" &&
    base.startsWith("http://localhost:")) ||
  (!url && process.env.NODE_ENV === "development");
export function database() {
  if (!url || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    throw Error("Supabase is not configured");
  return createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: instrumentedFetch },
  });
}
async function instrumentedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const started = performance.now();
  const kind = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const route = kind.includes("/rpc/membership") ? "membership_rpc" : kind.includes("/rpc/") ? "database_rpc" : kind.includes("/storage/") ? "storage" : kind.includes("/auth/") ? "auth" : "database_query";
  try {
    const response = await fetch(input, { ...init, cache: "no-store" });
    if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: route, duration_ms: Math.round((performance.now() - started) * 10) / 10, status: response.status }));
    return response;
  } catch (error) {
    if (process.env.PERFORMANCE_LOGS === "1") console.warn("[perf]", JSON.stringify({ area: route, duration_ms: Math.round((performance.now() - started) * 10) / 10, failed: true }));
    throw error;
  }
}
export async function auth() {
  const jar = await cookies();
  return createServerClient(
    url!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (items) => {
          try {
            for (const i of items) jar.set(i.name, i.value, i.options);
          } catch {
            /* Read-only server render */
          }
        },
      },
    },
  );
}
export const context = cache(async () => {
  const started = performance.now();
  if (sample)
    return {
      db: null,
      user: null,
      role: "",
      cfg: {
        demo: true,
        funding: true,
        applications: false,
        pricing: false,
        index_articles: false,
        index_gaps: false,
      },
      member: null,
    };
  const db = database(),
    {
      data: { user: identity },
    } = await (await auth()).auth.getUser();
  const user =
    (localLogin && identity?.app_metadata.provider === "email") ||
    (identity?.app_metadata.providers?.includes("google") &&
      identity.app_metadata.provider === "google")
      ? identity
      : null;
  const [cfg, role, m] = await Promise.all([
    db.from("platform_settings").select("*").single().throwOnError(),
    user
      ? db
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .maybeSingle()
      : null,
    db
      .rpc("membership", { u: user?.id ?? null })
      .single()
      .throwOnError(),
  ]);
  const result = {
    db,
    user,
    cfg: cfg.data,
    role: String(role?.data?.role || ""),
    member: m.data as {
      tier: string;
      allowance: number | null;
      spent: number;
      library: boolean;
      ends: string;
    },
  };
  if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "auth_context", duration_ms: Math.round((performance.now() - started) * 10) / 10, authenticated: Boolean(user), role: String(role?.data?.role || "") }));
  return result;
});
// Public pages need launch policy and membership defaults, but do not need to
// authenticate a visitor. Keep this read request-scoped and share it across
// metadata, the shell and the page body.
export const publicContext = cache(async () => {
  const started = performance.now();
  if (sample) {
    const value = await context();
    return { ...value, member: value.member as { tier: string; allowance: number | null; spent: number; library: boolean; ends: string } };
  }
  const db = database();
  const readSettings = unstable_cache(async () => {
    const { data, error } = await database().from("platform_settings").select("*").single();
    if (error) throw error;
    return data;
  }, ["public-platform-settings-v1"], { revalidate: 60, tags: ["launch-settings"] });
  const cfg = await readSettings();
  if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "public_settings", duration_ms: Math.round((performance.now() - started) * 10) / 10 }));
  return { db, cfg, member: null, user: null, role: "" };
});
export async function contentContext(isPrivate: boolean) {
  if (isPrivate) return context();
  return publicContext() as Promise<Awaited<ReturnType<typeof context>>>;
}
export async function observedStaff(owner = false) {
  const started = performance.now();
  const value = await staff(owner);
  if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "staff_authorization", duration_ms: Math.round((performance.now() - started) * 10) / 10, role: value.role }));
  return value;
}
export async function staff(owner = false) {
  const { db, user, role, cfg } = await context();
  if (!db || !user || !role || (owner && role !== "owner")) notFound();
  return { db, user, role, cfg };
}
const signedUrl = cache(async (bucket: string, path: string) =>
  { const started = performance.now(); const result = (await database().storage.from(bucket).createSignedUrl(path, 600)).data?.signedUrl; if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "signed_url", duration_ms: Math.round((performance.now() - started) * 10) / 10, bucket })); return result; },
);
export async function signed(bucket: string, path?: string) {
  if (!path || sample) return;
  return signedUrl(bucket, path);
}
export async function signedPublic(bucket: "logos" | "covers", path?: string) {
  if (!path || sample) return;
  const cached = unstable_cache(async (objectPath: string) => {
    const started = performance.now();
    const result = (await database().storage.from(bucket).createSignedUrl(objectPath, 86400)).data?.signedUrl;
    if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "public_signed_url", duration_ms: Math.round((performance.now() - started) * 10) / 10, bucket }));
    return result;
  }, ["public-signed-url-v1", bucket, path], { revalidate: 72000, tags: ["public-assets"] });
  return cached(path);
}
export const requestTime = cache(() => Date.now());
