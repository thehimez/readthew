import { auth, localLogin } from "../../lib/db";
import { notFound, redirect } from "next/navigation";
import { destination } from "../../lib/safe";
async function login(form: FormData) {
  "use server";
  if (!localLogin) notFound();
  const next = destination(String(form.get("next") || "/"));
  const { error } = await (
    await auth()
  ).auth.signInWithPassword({
    email: String(form.get("email")),
    password: String(form.get("password")),
  });
  if (error) redirect("/local-login?error=1&next=" + encodeURIComponent(next));
  redirect(next);
}
export default async function Local({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  if (!localLogin) notFound();
  const q = await searchParams;
  return (
    <main className="wrap">
      <form action={login} className="stack narrow">
        <a href="/" className="logo">
          W<i />
        </a>
        <h1>Local sign-in</h1>
        <p>Development only · Use the test credentials in .env.accounts.</p>
        {q.error && (
          <b role="alert">
            Sign-in failed. Check the password for this account.
          </b>
        )}
        <input
          type="hidden"
          name="next"
          value={destination(q.next || "/account")}
        />
        <label>
          Account
          <select name="email">
            <option value="owner@readthew.test">Studio owner</option>
            <option value="reader@readthew.test">Reader</option>
          </select>
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
          />
        </label>
        <button className="btn primary">Sign in</button>
      </form>
    </main>
  );
}
