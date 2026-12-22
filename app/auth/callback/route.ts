import { auth, base, database } from "../../../lib/db";
import { destination } from "../../../lib/safe";
function callbackOrigin(req: Request) {
  const requestUrl = new URL(req.url);
  if (["localhost", "127.0.0.1", "::1"].includes(requestUrl.hostname))
    return requestUrl.origin;
  return base;
}
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const siteOrigin = callbackOrigin(req);
  const { data, error } = await (
    await auth()
  ).auth.exchangeCodeForSession(q.get("code") || "");
  if (error || !data.user || data.user.app_metadata.provider !== "google")
    return new Response("Sign-in failed. Please try again.", { status: 401 });
  const db = database();
  const { data: rows } = await db
    .from("profiles")
    .upsert(
      { id: data.user.id, email: data.user.email },
      { ignoreDuplicates: true },
    )
    .select("id");
  await db
    .from("analytics_events")
    .insert({ event: rows?.length ? "signup" : "returning reader" });
  return Response.redirect(siteOrigin + destination(q.get("next")));
}
