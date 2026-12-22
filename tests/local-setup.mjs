import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(
  execFileSync("node_modules/.bin/supabase", ["status", "-o", "env"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }),
);
if (
  env.API_URL !== "http://127.0.0.1:54321" ||
  !env.SERVICE_ROLE_KEY ||
  !(env.PUBLISHABLE_KEY || env.ANON_KEY)
)
  throw Error("Check local API and keys: " + Object.keys(env));
if (
  existsSync(".env.local") &&
  !readFileSync(".env.local", "utf8").includes("W_LOCAL_LOGIN=1")
)
  throw Error("Existing env file");
writeFileSync(
  ".env.local",
  [
    "NEXT_PUBLIC_SUPABASE_URL=" + env.API_URL,
    "SUPABASE_URL=" + env.API_URL,
    "NEXT_PUBLIC_SITE_URL=http://localhost:3169",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" +
      (env.PUBLISHABLE_KEY || env.ANON_KEY),
    "SUPABASE_SERVICE_ROLE_KEY=" + env.SERVICE_ROLE_KEY,
    "W_LOCAL_LOGIN=1",
  ].join("\n") + "\n",
  { mode: 0o600 },
);
const db = createClient(env.API_URL, env.SERVICE_ROLE_KEY);
if (!existsSync(".env.accounts"))
  writeFileSync(
    ".env.accounts",
    ["owner", "reader"]
      .map((name) => name + "=" + randomBytes(16).toString("base64url"))
      .join("\n") + "\n",
    { mode: 0o600, flag: "wx" },
  );
const accounts = parseEnv(readFileSync(".env.accounts", "utf8"));
for (const name of ["owner", "reader"]) {
  const email = name + "@readthew.test";
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: accounts[name],
    email_confirm: true,
  });
  if (error && error.code !== "email_exists") throw error;
  const {
    data: { user },
    error: login,
  } = await createClient(
    env.API_URL,
    env.ANON_KEY || env.PUBLISHABLE_KEY,
  ).auth.signInWithPassword({ email, password: accounts[name] });
  if (login) throw login;
  await db.from("profiles").upsert({ id: user.id, email }).throwOnError();
  if (name === "owner")
    await db
      .from("user_roles")
      .upsert({ user_id: user.id, role: "owner" })
      .throwOnError();
  console.log(name, "authenticated");
}
await db
  .from("platform_settings")
  .update({ ai_enabled: true, retries: 1 })
  .eq("id", true)
  .throwOnError();
