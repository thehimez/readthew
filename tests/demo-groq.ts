import { readFileSync } from "node:fs";
import { generate } from "../supabase/functions/process-content-jobs/generate";
import { prepare } from "../supabase/functions/process-content-jobs/schema";
async function check() {
  for (const name of ["A", "B"]) {
    const raw = readFileSync("tests/fixtures/" + name + ".md", "utf8");
    const x = prepare(
      await generate(
        raw,
        "Auto",
        process.env.GROQ_MODEL!,
        35,
        process.env.GROQ_API_KEY!,
        async (uri, init) => {
          const res = await fetch(uri, init);
          if (!res.ok)
            console.warn(
              (await res.clone().json()).error?.message?.slice(0, 250),
            );
          return res;
        },
      ),
      raw,
      "Auto",
      crypto.randomUUID(),
    );
    console.log(
      x.story?.title,
      x.story?.slug,
      x.companies,
      x.gaps.length,
      x.story?.sections.length,
    );
    if (!x.story || !x.gaps.length || x.companies.length !== 2)
      throw Error("Incomplete example");
  }
}
check().catch((e) => {
  console.error(e.message.slice(0, 500));
  process.exitCode = 1;
});
