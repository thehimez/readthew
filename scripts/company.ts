// Saves a company and its SVG logo to Supabase. Read "Companies and logos" in posts/STYLE.md first.
//   npx tsx scripts/company.ts check <website> --name="Razorpay" --logo=<https link or file>
//   npx tsx --env-file=.env.local scripts/company.ts save <website> --name="Razorpay" --logo=<https link or file> --about="Payments for businesses" --category=Fintech --to=<supabase host>
// check writes nothing. A new company stays hidden from readers until a published story uses it.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { sanitizeLogo } from "../lib/svg";
import { domain, filename } from "../supabase/functions/process-content-jobs/schema";

const [command, website, ...flags] = process.argv.slice(2);
const flag = (name: string) => flags.find((x) => x.startsWith(`--${name}=`))?.slice(name.length + 3).trim();

async function readLogo(from: string) {
  if (!/^https?:/i.test(from)) return readFileSync(from, "utf8");
  if (!/^https:/i.test(from)) throw Error("The logo link must start with https://");
  const response = await fetch(from, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error(`The logo link did not open (${response.status}). Ask the owner for the SVG file.`);
  const text = await response.text();
  if (!/<svg[\s>]/i.test(text) || /<html[\s>]/i.test(text)) throw Error("The link is not an SVG file. Ask the owner for a direct SVG link or the file.");
  return text;
}
async function main() {
  if (!["check", "save"].includes(command)) throw Error("Use check or save");
  const name = flag("name"), from = flag("logo");
  if (!website || !name || !from) throw Error("A company needs its website, --name= and --logo=");
  const d = domain(website), file = filename(d), logo = sanitizeLogo(await readLogo(from));
  if (command === "check") return console.log(`OK: ${name} (${d}) will be saved with ${file}, ${logo.length} characters`);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw Error("Supabase is not configured");
  const host = new URL(url).host;
  if (flag("to") !== host) throw Error(`This would write to ${host}. Add --to=${host} to confirm.`);
  const db = createClient(url, key, { auth: { persistSession: false } });
  const path = `${randomUUID()}/${file}`;
  const upload = await db.storage.from("logos").upload(path, Buffer.from(logo), { contentType: "image/svg+xml" });
  if (upload.error) throw upload.error;
  const about = flag("about"), category = flag("category");
  await db.from("companies").upsert({ domain: d, name, ...(about && { description: about }), ...(category && { category }) }).throwOnError();
  await db.from("company_assets").upsert({ domain: d, filename: file, path, source: /^https:/i.test(from) ? from : "Supplied by the owner", rights: "Company logo, used to identify the company" }).throwOnError();
  await db.rpc("refresh_assets").throwOnError();
  console.log(`Saved ${name} (${d}) with ${file}`);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
