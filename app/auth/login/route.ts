import { auth, base, sample, localLogin } from "../../../lib/db";
import { destination } from "../../../lib/safe";
function callbackOrigin(req: Request) {
  const requestUrl = new URL(req.url);
  // OAuth started on localhost must return to that same local app, including
  // when the local server was launched with a production build.
  if (["localhost", "127.0.0.1", "::1"].includes(requestUrl.hostname))
    return requestUrl.origin;
  return base;
}
export async function GET(req: Request) {
  if (sample)
    return new Response(
      "Connect Supabase and Google OAuth to sign in locally.",
      { status: 503 },
    );
  const next = destination(new URL(req.url).searchParams.get("next"));
  const siteOrigin = callbackOrigin(req);
  if (localLogin)
    return new Response(null, {
      status: 302,
      headers: {
        Location: "/local-login?next=" + encodeURIComponent(next),
        "Cache-Control": "no-store",
      },
    });
  const { data } = await (
    await auth()
  ).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: siteOrigin + "/auth/callback?next=" + encodeURIComponent(next),
    },
  });
  return data.url
    ? Response.redirect(data.url)
    : new Response("Google login unavailable", { status: 503 });
}
